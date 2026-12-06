mod bluetooth;
mod pipewire;
mod protocol;
mod storage;

use bluetooth::BluetoothManager;
use pipewire::{AudioSink, AudioTelemetry, PipewireEqManager, WiredEqStatus, WiredFilter};
use protocol::a3947::{self, TouchGestureWire};
use protocol::presets::{self, EqPreset};
use protocol::{
    a3028, AmbientMode, AmbientState, AncAutomationMode, DeviceModel, DeviceState, PairedDevice,
    Q30AncScene, TouchSlot, TransparencyMode,
};
use serde::Deserialize;
use storage::CustomEqProfile;
use tauri::{AppHandle, State};

pub struct AppState {
    pub bt: BluetoothManager,
    pub pw_eq: PipewireEqManager,
}

#[derive(Debug, Deserialize)]
pub struct SetAmbientParams {
    pub mode: AmbientMode,
    pub anc_automation: AncAutomationMode,
    pub anc_manual_level: u8,
    pub transparency_mode: TransparencyMode,
    pub wind_noise_suppression: bool,
    pub environment_detection: bool,
    pub transport_scene: u8,
    pub q30_scene: Q30AncScene,
}

#[derive(Debug, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum DeviceSettingUpdate {
    Ldac { enabled: bool },
    DualConnection { enabled: bool },
    GamingMode { enabled: bool },
    WearDetection { enabled: bool },
    Surround3d { enabled: bool },
    LeakyCompensation { enabled: bool },
    Sidetone { enabled: bool },
    TouchTone { enabled: bool },
    InEarBeep { enabled: bool },
    LowBatteryAlert { enabled: bool },
    AutoPowerOff { enabled: bool, index: u8 },
    HearingProtect { enabled: bool, db_limit: u8 },
}

#[derive(Debug, Deserialize)]
pub struct TouchControlUpdate {
    pub side: String,    // "left" | "right"
    pub gesture: String, // "single" | "double" | "triple" | "long"
    pub enabled: bool,
    pub action: u8,
    pub single_ear_enabled: bool,
    pub single_ear_action: u8,
}

#[tauri::command]
async fn list_devices(state: State<'_, AppState>) -> Result<Vec<PairedDevice>, String> {
    state.bt.discover_devices().await
}

#[tauri::command]
async fn connect_device(
    mac: String,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<DeviceState, String> {
    state.bt.connect_device(&mac, app).await
}

#[tauri::command]
async fn disconnect_device(state: State<'_, AppState>) -> Result<(), String> {
    state.bt.disconnect_device().await;
    Ok(())
}

#[tauri::command]
async fn refresh_state(state: State<'_, AppState>) -> Result<DeviceState, String> {
    let (model, cur) = state.bt.active_model_and_state().await?;
    let pkt = match model {
        DeviceModel::Liberty4Nc => a3947::cmd_get_info(),
        DeviceModel::LifeQ30 | DeviceModel::LifeQ30Cc => a3028::cmd_get_info(),
    };
    state.bt.send_raw(pkt).await?;
    tokio::time::sleep(std::time::Duration::from_millis(220)).await;
    let (_, updated) = state.bt.active_model_and_state().await.unwrap_or((model, cur));
    Ok(updated)
}

#[tauri::command]
async fn get_audio_telemetry(mac: String) -> AudioTelemetry {
    pipewire::query_audio_telemetry(&mac).await
}

#[tauri::command]
async fn set_default_audio_output(mac: String) -> Result<(), String> {
    pipewire::set_default_sink_for_mac(&mac).await
}

#[tauri::command]
async fn set_ambient_sound(
    params: SetAmbientParams,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<DeviceState, String> {
    let (model, current) = state.bt.active_model_and_state().await?;
    let next_ambient = AmbientState {
        mode: params.mode,
        anc_automation: params.anc_automation,
        anc_manual_level: params.anc_manual_level.clamp(1, 5),
        anc_auto_level: current.ambient.anc_auto_level,
        transparency_mode: params.transparency_mode,
        wind_noise_suppression: params.wind_noise_suppression,
        wind_detected: current.ambient.wind_detected,
        environment_detection: params.environment_detection,
        transport_scene: params.transport_scene.min(3),
        q30_scene: params.q30_scene,
        q30_custom_anc: current.ambient.q30_custom_anc,
    };

    let pkt = match model {
        DeviceModel::Liberty4Nc => a3947::cmd_set_anc(&next_ambient),
        DeviceModel::LifeQ30 | DeviceModel::LifeQ30Cc => a3028::cmd_set_anc(&next_ambient),
    };

    state
        .bt
        .send_and_update(pkt, &app, |st| {
            st.ambient = next_ambient;
        })
        .await
}

#[tauri::command]
async fn set_eq(
    preset_id: u16,
    bands_db: [f32; 8],
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<DeviceState, String> {
    let (model, _) = state.bt.active_model_and_state().await?;
    let clamped: [f32; 8] = std::array::from_fn(|i| bands_db[i].clamp(-6.0, 6.0));
    let pkt = match model {
        DeviceModel::Liberty4Nc => a3947::cmd_set_eq(preset_id, &clamped),
        DeviceModel::LifeQ30 | DeviceModel::LifeQ30Cc => a3028::cmd_set_eq(preset_id, &clamped),
    };
    let is_custom = (preset_id >> 8) == 0xFE;

    state
        .bt
        .send_and_update(pkt, &app, |st| {
            st.eq.preset_id = preset_id;
            st.eq.is_custom = is_custom;
            st.eq.bands_db = clamped;
        })
        .await
}

#[tauri::command]
async fn set_touch_control(
    update: TouchControlUpdate,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<DeviceState, String> {
    let (model, current) = state.bt.active_model_and_state().await?;
    if model != DeviceModel::Liberty4Nc {
        return Err("Remapeamento de toque é suportado apenas na Liberty 4 NC.".to_string());
    }

    let is_right = match update.side.as_str() {
        "left" => false,
        "right" => true,
        other => return Err(format!("Lado inválido: {other}")),
    };

    let gesture_wire = match update.gesture.as_str() {
        "single" => TouchGestureWire::Single,
        "double" => TouchGestureWire::Double,
        "triple" => TouchGestureWire::Triple,
        "long" => TouchGestureWire::LongPress,
        other => return Err(format!("Gesto inválido: {other}")),
    };

    let new_slot = TouchSlot {
        enabled: update.enabled,
        action: update.action,
        single_ear_enabled: update.single_ear_enabled,
        single_ear_action: update.single_ear_action,
    };

    let current_slot = match (is_right, gesture_wire) {
        (false, TouchGestureWire::Single) => &current.touch.left_single,
        (true, TouchGestureWire::Single) => &current.touch.right_single,
        (false, TouchGestureWire::Double) => &current.touch.left_double,
        (true, TouchGestureWire::Double) => &current.touch.right_double,
        (false, TouchGestureWire::LongPress) => &current.touch.left_long,
        (true, TouchGestureWire::LongPress) => &current.touch.right_long,
        (false, TouchGestureWire::Triple) => &current.touch.left_triple,
        (true, TouchGestureWire::Triple) => &current.touch.right_triple,
    };

    if current_slot.enabled != new_slot.enabled
        || current_slot.single_ear_enabled != new_slot.single_ear_enabled
    {
        let en_pkt = a3947::cmd_set_touch_enable(
            is_right,
            gesture_wire,
            new_slot.enabled,
            new_slot.single_ear_enabled,
        );
        state.bt.send_raw(en_pkt).await?;
    }

    let act_pkt = a3947::cmd_set_touch_action(
        is_right,
        gesture_wire,
        new_slot.action,
        new_slot.single_ear_action,
    );

    state
        .bt
        .send_and_update(act_pkt, &app, |st| {
            let slot = match (is_right, gesture_wire) {
                (false, TouchGestureWire::Single) => &mut st.touch.left_single,
                (true, TouchGestureWire::Single) => &mut st.touch.right_single,
                (false, TouchGestureWire::Double) => &mut st.touch.left_double,
                (true, TouchGestureWire::Double) => &mut st.touch.right_double,
                (false, TouchGestureWire::LongPress) => &mut st.touch.left_long,
                (true, TouchGestureWire::LongPress) => &mut st.touch.right_long,
                (false, TouchGestureWire::Triple) => &mut st.touch.left_triple,
                (true, TouchGestureWire::Triple) => &mut st.touch.right_triple,
            };
            *slot = new_slot;
        })
        .await
}

#[tauri::command]
async fn set_anc_cycle(
    anc: bool,
    transparency: bool,
    normal: bool,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<DeviceState, String> {
    let enabled_count = anc as u8 + transparency as u8 + normal as u8;
    if enabled_count < 2 {
        return Err("Selecione ao menos dois modos no ciclo do botão.".to_string());
    }

    let (model, current) = state.bt.active_model_and_state().await?;
    if model != DeviceModel::Liberty4Nc {
        return Err("Ciclo de som ambiente é suportado apenas na Liberty 4 NC.".to_string());
    }

    let mut next_touch = current.touch.clone();
    next_touch.cycle_anc = anc;
    next_touch.cycle_trans = transparency;
    next_touch.cycle_normal = normal;
    let mask = next_touch.cycle_mask();
    let pkt = a3947::cmd_set_anc_cycle(mask);

    state
        .bt
        .send_and_update(pkt, &app, |st| {
            st.touch = next_touch;
        })
        .await
}

#[tauri::command]
async fn set_device_setting(
    setting: DeviceSettingUpdate,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<DeviceState, String> {
    let (model, _) = state.bt.active_model_and_state().await?;
    if model != DeviceModel::Liberty4Nc {
        return Err("Este ajuste avançado está disponível para a Liberty 4 NC.".to_string());
    }

    let pkt = match &setting {
        DeviceSettingUpdate::Ldac { enabled } => a3947::cmd_set_ldac(*enabled),
        DeviceSettingUpdate::DualConnection { enabled } => a3947::cmd_set_dual_connection(*enabled),
        DeviceSettingUpdate::GamingMode { enabled } => a3947::cmd_set_gaming_mode(*enabled),
        DeviceSettingUpdate::WearDetection { enabled } => a3947::cmd_set_wear_detection(*enabled),
        DeviceSettingUpdate::Surround3d { enabled } => a3947::cmd_set_surround_3d(*enabled),
        DeviceSettingUpdate::LeakyCompensation { enabled } => {
            a3947::cmd_set_leaky_compensation(*enabled)
        }
        DeviceSettingUpdate::Sidetone { enabled } => a3947::cmd_set_sidetone(*enabled),
        DeviceSettingUpdate::TouchTone { enabled } => a3947::cmd_set_touch_tone(*enabled),
        DeviceSettingUpdate::InEarBeep { enabled } => a3947::cmd_set_in_ear_beep(*enabled),
        DeviceSettingUpdate::LowBatteryAlert { enabled } => {
            a3947::cmd_set_low_battery_alert(*enabled)
        }
        DeviceSettingUpdate::AutoPowerOff { enabled, index } => {
            a3947::cmd_set_auto_power_off(*enabled, *index)
        }
        DeviceSettingUpdate::HearingProtect { enabled, db_limit } => {
            a3947::cmd_set_hearing_protect(*enabled, *db_limit)
        }
    };

    state
        .bt
        .send_and_update(pkt, &app, |st| match setting {
            DeviceSettingUpdate::Ldac { enabled } => st.settings.ldac = enabled,
            DeviceSettingUpdate::DualConnection { enabled } => {
                st.settings.dual_connection = enabled
            }
            DeviceSettingUpdate::GamingMode { enabled } => st.settings.gaming_mode = enabled,
            DeviceSettingUpdate::WearDetection { enabled } => st.settings.wear_detection = enabled,
            DeviceSettingUpdate::Surround3d { enabled } => st.settings.surround_3d = enabled,
            DeviceSettingUpdate::LeakyCompensation { enabled } => {
                st.settings.leaky_compensation = enabled
            }
            DeviceSettingUpdate::Sidetone { enabled } => st.settings.sidetone = enabled,
            DeviceSettingUpdate::TouchTone { enabled } => st.settings.touch_tone = enabled,
            DeviceSettingUpdate::InEarBeep { enabled } => st.settings.in_ear_beep = enabled,
            DeviceSettingUpdate::LowBatteryAlert { enabled } => {
                st.settings.low_battery_alert = enabled
            }
            DeviceSettingUpdate::AutoPowerOff { enabled, index } => {
                st.settings.auto_power_off_enabled = enabled;
                st.settings.auto_power_off_index = index.min(3);
            }
            DeviceSettingUpdate::HearingProtect { enabled, db_limit } => {
                st.settings.hearing_protect_enabled = enabled;
                st.settings.hearing_protect_db = db_limit.clamp(70, 100);
            }
        })
        .await
}

#[tauri::command]
fn get_official_presets() -> Vec<EqPreset> {
    presets::all_presets()
}

#[tauri::command]
fn list_custom_eqs() -> Result<Vec<CustomEqProfile>, String> {
    storage::list_custom_eqs()
}

#[tauri::command]
fn save_custom_eq(name: String, bands_db: [f32; 8]) -> Result<CustomEqProfile, String> {
    storage::save_custom_eq(name, bands_db)
}

#[tauri::command]
fn delete_custom_eq(id: String) -> Result<Vec<CustomEqProfile>, String> {
    storage::delete_custom_eq(&id)
}

#[tauri::command]
async fn list_audio_sinks() -> Result<Vec<AudioSink>, String> {
    pipewire::list_wired_sinks().await
}

#[tauri::command]
async fn apply_wired_eq(
    target_sink: String,
    preamp_db: f32,
    filters: Vec<WiredFilter>,
    state: State<'_, AppState>,
) -> Result<WiredEqStatus, String> {
    state.pw_eq.apply(target_sink, preamp_db, filters).await
}

#[tauri::command]
async fn stop_wired_eq(state: State<'_, AppState>) -> Result<(), String> {
    state.pw_eq.stop().await
}

#[tauri::command]
async fn get_wired_eq_status(state: State<'_, AppState>) -> Result<WiredEqStatus, String> {
    Ok(state.pw_eq.status().await)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| tracing_subscriber::EnvFilter::new("info")),
        )
        .init();

    use tauri::Manager;
    tauri::Builder::default()
        .manage(AppState {
            bt: BluetoothManager::new(),
            pw_eq: PipewireEqManager::new(),
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::Destroyed = event {
                let state = window.state::<AppState>();
                state.pw_eq.shutdown_blocking();
            }
        })
        .invoke_handler(tauri::generate_handler![
            list_devices,
            connect_device,
            disconnect_device,
            refresh_state,
            get_audio_telemetry,
            set_default_audio_output,
            set_ambient_sound,
            set_eq,
            set_touch_control,
            set_anc_cycle,
            set_device_setting,
            get_official_presets,
            list_custom_eqs,
            save_custom_eq,
            delete_custom_eq,
            list_audio_sinks,
            apply_wired_eq,
            stop_wired_eq,
            get_wired_eq_status,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Sounddeck");
}
