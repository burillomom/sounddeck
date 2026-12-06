use crate::protocol::{
    apply_inbound_packet, parse_initial_state, DeviceModel, DeviceState, FrameExtractor,
    PairedDevice,
};
use std::collections::HashMap;
use std::os::fd::OwnedFd as StdOwnedFd;
use std::os::unix::net::UnixStream as StdUnixStream;
use std::sync::Arc;
use tauri::{AppHandle, Emitter};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::UnixStream;
use tokio::sync::{mpsc, oneshot, Mutex};
use tokio::task::JoinHandle;
use tracing::{debug, info, warn};
use zbus::zvariant::{ObjectPath, OwnedFd, OwnedObjectPath, OwnedValue, Value};

type ManagedObjects = HashMap<OwnedObjectPath, HashMap<String, HashMap<String, OwnedValue>>>;

struct ProfileCallback {
    pending: Arc<Mutex<HashMap<String, oneshot::Sender<StdOwnedFd>>>>,
}

#[zbus::interface(name = "org.bluez.Profile1")]
impl ProfileCallback {
    async fn release(&self) {
        debug!("BlueZ Profile1 released");
    }

    async fn new_connection(
        &self,
        device: ObjectPath<'_>,
        fd: OwnedFd,
        _fd_properties: HashMap<String, OwnedValue>,
    ) -> zbus::fdo::Result<()> {
        let key = device.as_str().to_string();
        let std_fd: StdOwnedFd = fd.into();
        let mut guard = self.pending.lock().await;
        if let Some(tx) = guard.remove(&key) {
            let _ = tx.send(std_fd);
            Ok(())
        } else {
            warn!("Unexpected NewConnection for {key} with no pending waiter");
            Err(zbus::fdo::Error::Failed("No pending connection".to_string()))
        }
    }

    async fn request_disconnection(&self, device: ObjectPath<'_>) -> zbus::fdo::Result<()> {
        debug!("BlueZ RequestDisconnection for {}", device.as_str());
        Ok(())
    }
}

struct ActiveSession {
    mac: String,
    model: DeviceModel,
    state: Arc<Mutex<DeviceState>>,
    tx: mpsc::Sender<Vec<u8>>,
    reader_task: JoinHandle<()>,
    writer_task: JoinHandle<()>,
}

pub struct BluetoothManager {
    dbus: Mutex<Option<zbus::Connection>>,
    registered_uuids: Mutex<HashMap<String, String>>,
    pending: Arc<Mutex<HashMap<String, oneshot::Sender<StdOwnedFd>>>>,
    session: Mutex<Option<ActiveSession>>,
}

impl BluetoothManager {
    pub fn new() -> Self {
        Self {
            dbus: Mutex::new(None),
            registered_uuids: Mutex::new(HashMap::new()),
            pending: Arc::new(Mutex::new(HashMap::new())),
            session: Mutex::new(None),
        }
    }

    async fn get_bus(&self) -> Result<zbus::Connection, String> {
        let mut guard = self.dbus.lock().await;
        if let Some(conn) = guard.as_ref() {
            return Ok(conn.clone());
        }
        let conn = zbus::Connection::system()
            .await
            .map_err(|e| format!("Não foi possível conectar ao barramento D-Bus do sistema: {e}"))?;
        *guard = Some(conn.clone());
        Ok(conn)
    }

    async fn ensure_profile_registered(&self, uuid: &str) -> Result<(), String> {
        let key = uuid.to_ascii_lowercase();
        {
            let reg = self.registered_uuids.lock().await;
            if reg.contains_key(&key) {
                return Ok(());
            }
        }

        let bus = self.get_bus().await?;
        let suffix: String = key.chars().filter(|c| c.is_ascii_alphanumeric()).collect();
        let profile_path = format!("/org/sounddeck/profile/{suffix}");

        let iface = ProfileCallback {
            pending: self.pending.clone(),
        };
        bus.object_server()
            .at(profile_path.as_str(), iface)
            .await
            .map_err(|e| format!("Erro ao exportar org.bluez.Profile1: {e}"))?;

        let mut opts: HashMap<&str, Value<'_>> = HashMap::new();
        opts.insert("Role", Value::from("client"));
        opts.insert("AutoConnect", Value::from(false));

        let obj_path = ObjectPath::try_from(profile_path.as_str())
            .map_err(|e| format!("ObjectPath inválido: {e}"))?;

        let proxy = zbus::Proxy::new(
            &bus,
            "org.bluez",
            "/org/bluez",
            "org.bluez.ProfileManager1",
        )
        .await
        .map_err(|e| format!("Erro ao criar proxy BlueZ ProfileManager1: {e}"))?;

        let res: Result<(), zbus::Error> = proxy
            .call("RegisterProfile", &(obj_path, key.as_str(), opts))
            .await;

        if let Err(e) = res {
            let msg = e.to_string();
            if !msg.contains("AlreadyExists") {
                return Err(format!("Falha ao registrar perfil SPP no BlueZ: {e}"));
            }
        }

        let mut reg = self.registered_uuids.lock().await;
        reg.insert(key, profile_path);
        Ok(())
    }

    pub async fn discover_devices(&self) -> Result<Vec<PairedDevice>, String> {
        let bus = self.get_bus().await?;
        let active_mac = {
            let s = self.session.lock().await;
            s.as_ref().map(|a| a.mac.clone())
        };

        let objects = fetch_managed_objects(&bus).await?;
        let mut devices = Vec::new();

        for (_path, ifaces) in &objects {
            let Some(dev) = ifaces.get("org.bluez.Device1") else {
                continue;
            };
            let paired = prop_bool(dev, "Paired").unwrap_or(false);
            if !paired {
                continue;
            }
            let mac = prop_str(dev, "Address").unwrap_or_default();
            let name = prop_str(dev, "Alias")
                .or_else(|| prop_str(dev, "Name"))
                .unwrap_or_else(|| mac.clone());
            let uuids = prop_str_vec(dev, "UUIDs");

            let Some(model) = DeviceModel::detect(&name, &uuids) else {
                continue;
            };

            let bt_connected = prop_bool(dev, "Connected").unwrap_or(false);
            let bt_battery_pct = ifaces
                .get("org.bluez.Battery1")
                .and_then(|b| prop_u8(b, "Percentage"));

            devices.push(PairedDevice {
                rfcomm_connected: active_mac.as_deref() == Some(mac.as_str()),
                mac,
                name,
                model,
                model_code: model.code().to_string(),
                spp_uuid: model.spp_uuid().to_string(),
                bt_connected,
                bt_battery_pct,
            });
        }

        devices.sort_by(|a, b| {
            b.bt_connected
                .cmp(&a.bt_connected)
                .then_with(|| a.name.cmp(&b.name))
        });
        Ok(devices)
    }

    pub async fn connect_device(
        &self,
        mac: &str,
        app_handle: AppHandle,
    ) -> Result<DeviceState, String> {
        // If already connected to this MAC, just refresh and return current state.
        {
            let guard = self.session.lock().await;
            if let Some(active) = guard.as_ref() {
                if active.mac.eq_ignore_ascii_case(mac) {
                    let st = active.state.lock().await.clone();
                    return Ok(st);
                }
            }
        }

        self.disconnect_device().await;

        let devices = self.discover_devices().await?;
        let target = devices
            .into_iter()
            .find(|d| d.mac.eq_ignore_ascii_case(mac))
            .ok_or_else(|| format!("Dispositivo {mac} não encontrado nos fones Soundcore pareados."))?;

        let bus = self.get_bus().await?;
        let objects = fetch_managed_objects(&bus).await?;
        let dev_path = objects
            .iter()
            .find_map(|(path, ifaces)| {
                let dev = ifaces.get("org.bluez.Device1")?;
                let addr = prop_str(dev, "Address")?;
                if addr.eq_ignore_ascii_case(&target.mac) {
                    Some(path.to_string())
                } else {
                    None
                }
            })
            .ok_or_else(|| format!("Caminho D-Bus do dispositivo {} não encontrado.", target.mac))?;

        let dev_proxy = zbus::Proxy::new(
            &bus,
            "org.bluez",
            dev_path.as_str(),
            "org.bluez.Device1",
        )
        .await
        .map_err(|e| format!("Erro ao abrir proxy BlueZ Device1: {e}"))?;

        if !target.bt_connected {
            info!("Bluetooth link for {} is disconnected; calling Device1.Connect()", target.mac);
            let _: () = dev_proxy
                .call("Connect", &())
                .await
                .map_err(|e| format!("Não foi possível conectar ao fone via Bluetooth (verifique se está ligado): {e}"))?;
        }

        self.ensure_profile_registered(&target.spp_uuid).await?;

        let (fd_tx, fd_rx) = oneshot::channel::<StdOwnedFd>();
        {
            let mut pend = self.pending.lock().await;
            pend.insert(dev_path.clone(), fd_tx);
        }

        let connect_res: Result<(), zbus::Error> = dev_proxy
            .call("ConnectProfile", &(target.spp_uuid.as_str(),))
            .await;

        if let Err(e) = connect_res {
            let mut pend = self.pending.lock().await;
            pend.remove(&dev_path);
            return Err(format!("Falha ao abrir canal SPP ({}): {e}", target.spp_uuid));
        }

        let std_fd = tokio::time::timeout(std::time::Duration::from_secs(6), fd_rx)
            .await
            .map_err(|_| "Tempo esgotado aguardando socket RFCOMM do BlueZ.".to_string())?
            .map_err(|_| "Canal RFCOMM cancelado antes da entrega do socket.".to_string())?;

        let std_stream = StdUnixStream::from(std_fd);
        std_stream
            .set_nonblocking(true)
            .map_err(|e| format!("Falha ao configurar socket não-bloqueante: {e}"))?;
        let tokio_stream = UnixStream::from_std(std_stream)
            .map_err(|e| format!("Falha ao encapsular stream RFCOMM no Tokio: {e}"))?;

        let (mut read_half, mut write_half) = tokio::io::split(tokio_stream);
        let (tx, mut rx) = mpsc::channel::<Vec<u8>>(64);

        let writer_task = tokio::spawn(async move {
            while let Some(bytes) = rx.recv().await {
                if let Err(e) = write_half.write_all(&bytes).await {
                    warn!("RFCOMM write error: {e}");
                    break;
                }
                let _ = write_half.flush().await;
                tokio::time::sleep(std::time::Duration::from_millis(35)).await;
            }
        });

        let (init_tx, init_rx) = oneshot::channel::<DeviceState>();
        let init_tx_slot = Arc::new(Mutex::new(Some(init_tx)));
        let shared_state: Arc<Mutex<Option<Arc<Mutex<DeviceState>>>>> = Arc::new(Mutex::new(None));

        let target_mac = target.mac.clone();
        let target_name = target.name.clone();
        let target_model = target.model;
        let app_for_reader = app_handle.clone();
        let shared_for_reader = shared_state.clone();
        let init_slot_for_reader = init_tx_slot.clone();

        let reader_task = tokio::spawn(async move {
            let mut extractor = FrameExtractor::default();
            let mut buf = [0u8; 2048];
            loop {
                match read_half.read(&mut buf).await {
                    Ok(0) => {
                        info!("RFCOMM EOF for {}", target_mac);
                        let _ = app_for_reader.emit("device-disconnected", &target_mac);
                        break;
                    }
                    Ok(n) => {
                        let packets = extractor.push(&buf[..n]);
                        for pkt in packets {
                            let existing_opt = { shared_for_reader.lock().await.clone() };
                            if let Some(st_arc) = existing_opt {
                                let mut st = st_arc.lock().await;
                                if apply_inbound_packet(&mut st, &pkt) {
                                    let snapshot = st.clone();
                                    drop(st);
                                    let _ = app_for_reader.emit("device-state", &snapshot);
                                }
                            } else if let Some(initial) =
                                parse_initial_state(&target_mac, &target_name, target_model, &pkt)
                            {
                                let st_arc = Arc::new(Mutex::new(initial.clone()));
                                *shared_for_reader.lock().await = Some(st_arc);
                                if let Some(tx_once) = init_slot_for_reader.lock().await.take() {
                                    let _ = tx_once.send(initial);
                                }
                            }
                        }
                    }
                    Err(e) => {
                        warn!("RFCOMM read error for {}: {e}", target_mac);
                        let _ = app_for_reader.emit("device-disconnected", &target_mac);
                        break;
                    }
                }
            }
        });

        // Request full device info packet (`01 01`).
        let get_info = match target.model {
            DeviceModel::Liberty4Nc => crate::protocol::a3947::cmd_get_info(),
            DeviceModel::LifeQ30 | DeviceModel::LifeQ30Cc => crate::protocol::a3028::cmd_get_info(),
        };
        tx.send(get_info.clone())
            .await
            .map_err(|_| "Falha ao enfileirar comando inicial 01 01.".to_string())?;

        // Retry once after 900ms if the headset hasn't answered yet.
        let initial_state = match tokio::time::timeout(std::time::Duration::from_millis(1200), init_rx).await {
            Ok(Ok(st)) => st,
            Ok(Err(_)) => {
                reader_task.abort();
                writer_task.abort();
                return Err("Conexão encerrada antes de receber o estado do fone.".to_string());
            }
            Err(_) => {
                // Can't reuse moved `init_rx`, so wait on `shared_state` polling after retry
                let _ = tx.send(get_info).await;
                let mut found = None;
                for _ in 0..30 {
                    tokio::time::sleep(std::time::Duration::from_millis(100)).await;
                    if let Some(st_arc) = shared_state.lock().await.as_ref() {
                        found = Some(st_arc.lock().await.clone());
                        break;
                    }
                }
                match found {
                    Some(st) => st,
                    None => {
                        reader_task.abort();
                        writer_task.abort();
                        return Err("O fone conectou ao RFCOMM mas não respondeu ao pacote de estado (01 01).".to_string());
                    }
                }
            }
        };

        let st_arc = shared_state
            .lock()
            .await
            .clone()
            .unwrap_or_else(|| Arc::new(Mutex::new(initial_state.clone())));

        *self.session.lock().await = Some(ActiveSession {
            mac: target.mac,
            model: target.model,
            state: st_arc,
            tx,
            reader_task,
            writer_task,
        });

        Ok(initial_state)
    }

    pub async fn disconnect_device(&self) {
        let old = self.session.lock().await.take();
        if let Some(active) = old {
            active.reader_task.abort();
            active.writer_task.abort();
        }
    }

    pub async fn active_model_and_state(&self) -> Result<(DeviceModel, DeviceState), String> {
        let guard = self.session.lock().await;
        let active = guard
            .as_ref()
            .ok_or_else(|| "Nenhum fone conectado no momento.".to_string())?;
        let st = active.state.lock().await.clone();
        Ok((active.model, st))
    }

    pub async fn send_and_update<F>(
        &self,
        packet: Vec<u8>,
        app_handle: &AppHandle,
        updater: F,
    ) -> Result<DeviceState, String>
    where
        F: FnOnce(&mut DeviceState),
    {
        let (tx, st_arc) = {
            let guard = self.session.lock().await;
            let active = guard
                .as_ref()
                .ok_or_else(|| "Nenhum fone conectado no momento.".to_string())?;
            (active.tx.clone(), active.state.clone())
        };

        tx.send(packet)
            .await
            .map_err(|_| "Canal de envio RFCOMM fechado.".to_string())?;

        let snapshot = {
            let mut st = st_arc.lock().await;
            updater(&mut st);
            st.clone()
        };
        let _ = app_handle.emit("device-state", &snapshot);
        Ok(snapshot)
    }

    pub async fn send_raw(&self, packet: Vec<u8>) -> Result<(), String> {
        let tx = {
            let guard = self.session.lock().await;
            let active = guard
                .as_ref()
                .ok_or_else(|| "Nenhum fone conectado no momento.".to_string())?;
            active.tx.clone()
        };
        tx.send(packet)
            .await
            .map_err(|_| "Canal de envio RFCOMM fechado.".to_string())
    }
}

async fn fetch_managed_objects(bus: &zbus::Connection) -> Result<ManagedObjects, String> {
    let proxy = zbus::Proxy::new(
        bus,
        "org.bluez",
        "/",
        "org.freedesktop.DBus.ObjectManager",
    )
    .await
    .map_err(|e| format!("Erro ao criar ObjectManager BlueZ: {e}"))?;

    proxy
        .call("GetManagedObjects", &())
        .await
        .map_err(|e| format!("Erro ao listar dispositivos Bluetooth no BlueZ: {e}"))
}

fn prop_str(props: &HashMap<String, OwnedValue>, key: &str) -> Option<String> {
    props.get(key).and_then(|v| {
        let val: &Value<'_> = v;
        if let Value::Str(s) = val {
            Some(s.to_string())
        } else {
            None
        }
    })
}

fn prop_bool(props: &HashMap<String, OwnedValue>, key: &str) -> Option<bool> {
    props.get(key).and_then(|v| {
        let val: &Value<'_> = v;
        if let Value::Bool(b) = val {
            Some(*b)
        } else {
            None
        }
    })
}

fn prop_u8(props: &HashMap<String, OwnedValue>, key: &str) -> Option<u8> {
    props.get(key).and_then(|v| {
        let val: &Value<'_> = v;
        if let Value::U8(n) = val {
            Some(*n)
        } else {
            None
        }
    })
}

fn prop_str_vec(props: &HashMap<String, OwnedValue>, key: &str) -> Vec<String> {
    let Some(val) = props.get(key) else {
        return Vec::new();
    };
    let val: &Value<'_> = val;
    if let Value::Array(arr) = val {
        arr.iter()
            .filter_map(|item| {
                if let Value::Str(s) = item {
                    Some(s.to_string())
                } else {
                    None
                }
            })
            .collect()
    } else {
        Vec::new()
    }
}
