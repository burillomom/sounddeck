import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Bluetooth, X } from "lucide-react";
import { api, type DeviceSettingUpdate, type SetAmbientParams, type TouchControlUpdate } from "./api";
import { AmbientConsole } from "./components/AmbientConsole";
import { ControlsPanel } from "./components/ControlsPanel";
import { EqualizerPanel } from "./components/EqualizerPanel";
import { HeadphoneStage3D } from "./components/HeadphoneStage3D";
import { SettingsPanel } from "./components/SettingsPanel";
import { TopBar, type AppTab } from "./components/TopBar";
import { WiredEqualizerPanel } from "./components/WiredEqualizerPanel";
import { WiredStagePanel } from "./components/WiredStagePanel";
import type {
  AudioSink,
  AudioTelemetry,
  CustomEqProfile,
  DeviceState,
  EqPreset,
  PairedDevice,
  WiredEqStatus,
  WiredFilter,
  WiredModel,
} from "./types";

function readInitialTab(): AppTab {
  const param = new URLSearchParams(window.location.search).get("tab");
  if (param === "controls" || param === "settings" || param === "sound") {
    return param;
  }
  return "sound";
}

export function App() {
  const [devices, setDevices] = useState<PairedDevice[]>([]);
  const [selectedMac, setSelectedMac] = useState<string | null>(null);
  const [selectedWired, setSelectedWired] = useState<WiredModel | null>(null);
  const [audioSinks, setAudioSinks] = useState<AudioSink[]>([]);
  const [selectedSink, setSelectedSink] = useState<string>("");
  const [wiredEqStatus, setWiredEqStatus] = useState<WiredEqStatus>({
    active: false,
    target_sink: null,
    preamp_db: 0,
    filter_count: 0,
  });
  const lastWiredPayloadRef = useRef<{ preamp: number; filters: WiredFilter[] }>({
    preamp: 0,
    filters: [],
  });
  const [deviceState, setDeviceState] = useState<DeviceState | null>(null);
  const [telemetry, setTelemetry] = useState<AudioTelemetry | null>(null);
  const [officialPresets, setOfficialPresets] = useState<EqPreset[]>([]);
  const [customProfiles, setCustomProfiles] = useState<CustomEqProfile[]>([]);
  const [activeTab, setActiveTab] = useState<AppTab>(readInitialTab);
  const [connecting, setConnecting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedMacRef = useRef<string | null>(null);
  selectedMacRef.current = selectedMac;

  const refreshTelemetry = useCallback(async (mac: string | null) => {
    if (!mac) {
      setTelemetry(null);
      return;
    }
    try {
      const t = await api.getAudioTelemetry(mac);
      if (selectedMacRef.current === mac) {
        setTelemetry(t);
      }
    } catch {
      // Non-fatal if pactl isn't available
    }
  }, []);

  const connectMac = useCallback(
    async (mac: string) => {
      setConnecting(true);
      setError(null);
      try {
        const st = await api.connectDevice(mac);
        setDeviceState(st);
        setDevices((prev) =>
          prev.map((d) => ({
            ...d,
            rfcomm_connected: d.mac === mac,
            bt_connected: d.mac === mac ? true : d.bt_connected,
          }))
        );
        await refreshTelemetry(mac);
      } catch (err) {
        setError(String(err));
        setDeviceState(null);
      } finally {
        setConnecting(false);
      }
    },
    [refreshTelemetry]
  );

  const reloadDevices = useCallback(
    async (autoConnect = false) => {
      setBusy(true);
      try {
        const list = await api.listDevices();
        setDevices(list);
        const current = selectedMacRef.current;
        const currentDev = current ? list.find((d) => d.mac === current) : undefined;
        const chosen =
          (currentDev && currentDev.bt_connected ? currentDev : undefined) ||
          list.find((d) => d.bt_connected) ||
          currentDev ||
          list[0] ||
          null;

        if (chosen) {
          setSelectedMac(chosen.mac);
          await refreshTelemetry(chosen.mac);
          if (autoConnect && chosen.bt_connected) {
            await connectMac(chosen.mac);
          }
        } else {
          setSelectedMac(null);
          setDeviceState(null);
        }
      } catch (err) {
        setError(String(err));
      } finally {
        setBusy(false);
      }
    },
    [connectMac, refreshTelemetry]
  );

  const refreshSinks = useCallback(async () => {
    try {
      const sinks = await api.listAudioSinks();
      setAudioSinks(sinks);
      setSelectedSink((prev) => {
        if (prev && sinks.some((s) => s.name === prev)) return prev;
        return sinks.find((s) => s.is_default)?.name ?? sinks[0]?.name ?? "";
      });
      const st = await api.getWiredEqStatus();
      setWiredEqStatus(st);
    } catch {
      /* non-fatal */
    }
  }, []);

  useEffect(() => {
    Promise.all([api.getOfficialPresets(), api.listCustomEqs()])
      .then(([official, custom]) => {
        setOfficialPresets(official);
        setCustomProfiles(custom);
      })
      .catch((err) => setError(String(err)));

    reloadDevices(true);
    refreshSinks();

    let unlistenState: (() => void) | undefined;
    let unlistenDisc: (() => void) | undefined;

    api.onDeviceState((st) => {
      if (st.mac === selectedMacRef.current) {
        setDeviceState(st);
      }
    }).then((fn) => {
      unlistenState = fn;
    });

    api.onDeviceDisconnected((mac) => {
      setDevices((prev) =>
        prev.map((d) => (d.mac === mac ? { ...d, rfcomm_connected: false } : d))
      );
      if (mac === selectedMacRef.current) {
        setDeviceState(null);
      }
    }).then((fn) => {
      unlistenDisc = fn;
    });

    return () => {
      unlistenState?.();
      unlistenDisc?.();
    };
  }, [reloadDevices]);

  useEffect(() => {
    if (!selectedMac) return;
    const timer = window.setInterval(() => {
      refreshTelemetry(selectedMac);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [selectedMac, refreshTelemetry]);

  // Watch BlueZ so headphones that power on/off appear/disappear in the top bar,
  // and auto-attach the control channel when the selected one comes online.
  const connectingRef = useRef(false);
  connectingRef.current = connecting;
  useEffect(() => {
    const timer = window.setInterval(async () => {
      if (connectingRef.current) return;
      try {
        const list = await api.listDevices();
        setDevices(list);
        const cur = selectedMacRef.current;
        const curDev = cur ? list.find((d) => d.mac === cur) : undefined;
        if (curDev?.bt_connected && !curDev.rfcomm_connected) {
          await connectMac(curDev.mac);
        } else if (!curDev?.bt_connected) {
          const other = list.find((d) => d.bt_connected);
          if (other && other.mac !== cur) {
            setSelectedMac(other.mac);
            setDeviceState(null);
            await refreshTelemetry(other.mac);
            await connectMac(other.mac);
          }
        }
      } catch {
        /* transient D-Bus hiccup: try again next tick */
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [connectMac, refreshTelemetry]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === "1") setActiveTab("sound");
      if (e.key === "2") setActiveTab("controls");
      if (e.key === "3") setActiveTab("settings");
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleSelectDevice = async (mac: string) => {
    setSelectedWired(null);
    if (mac === selectedMac && deviceState) return;
    setError(null);
    setSelectedMac(mac);
    setDeviceState(null);
    await api.disconnectDevice().catch(() => {});
    setDevices((prev) => prev.map((d) => ({ ...d, rfcomm_connected: false })));
    await refreshTelemetry(mac);

    const target = devices.find((d) => d.mac === mac);
    if (target?.bt_connected) {
      await connectMac(mac);
    }
  };

  const handleSelectWired = (model: WiredModel) => {
    setError(null);
    setSelectedWired(model);
    refreshSinks();
  };

  const handleApplyWiredEq = async (preampDb: number, filters: WiredFilter[]) => {
    lastWiredPayloadRef.current = { preamp: preampDb, filters };
    if (!selectedSink) return;
    try {
      const st = await api.applyWiredEq(selectedSink, preampDb, filters);
      setWiredEqStatus(st);
    } catch (err) {
      setError(String(err));
    }
  };

  const handleToggleWiredEq = async () => {
    if (!selectedSink) return;
    setBusy(true);
    setError(null);
    try {
      if (wiredEqStatus.active) {
        await api.stopWiredEq();
        setWiredEqStatus((prev) => ({ ...prev, active: false }));
      } else {
        const { preamp, filters } = lastWiredPayloadRef.current;
        const st = await api.applyWiredEq(selectedSink, preamp, filters);
        setWiredEqStatus(st);
      }
    } catch (err) {
      setError(String(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSelectWiredSink = async (sinkName: string) => {
    setSelectedSink(sinkName);
    if (wiredEqStatus.active && sinkName) {
      try {
        const { preamp, filters } = lastWiredPayloadRef.current;
        const st = await api.applyWiredEq(sinkName, preamp, filters);
        setWiredEqStatus(st);
      } catch (err) {
        setError(String(err));
      }
    }
  };

  const handleRefresh = async () => {
    setError(null);
    if (selectedWired) {
      await refreshSinks();
      return;
    }
    if (deviceState) {
      setBusy(true);
      try {
        const updated = await api.refreshState();
        setDeviceState(updated);
        await refreshTelemetry(updated.mac);
      } catch (err) {
        setError(String(err));
      } finally {
        setBusy(false);
      }
    } else {
      await reloadDevices(true);
      await refreshSinks();
    }
  };

  const handleSetDefaultOutput = async (mac: string) => {
    try {
      await api.setDefaultAudioOutput(mac);
      await refreshTelemetry(mac);
    } catch (err) {
      setError(String(err));
    }
  };

  const handleChangeAmbient = async (params: SetAmbientParams) => {
    try {
      const updated = await api.setAmbientSound(params);
      setDeviceState(updated);
    } catch (err) {
      setError(String(err));
    }
  };

  const handleApplyEq = async (presetId: number, bandsDb: number[]) => {
    try {
      const updated = await api.setEq(presetId, bandsDb);
      setDeviceState(updated);
    } catch (err) {
      setError(String(err));
    }
  };

  const handleSaveCustomEq = async (name: string, bandsDb: number[]) => {
    try {
      await api.saveCustomEq(name, bandsDb);
      const list = await api.listCustomEqs();
      setCustomProfiles(list);
    } catch (err) {
      setError(String(err));
    }
  };

  const handleDeleteCustomEq = async (id: string) => {
    try {
      const list = await api.deleteCustomEq(id);
      setCustomProfiles(list);
    } catch (err) {
      setError(String(err));
    }
  };

  const handleUpdateTouch = async (update: TouchControlUpdate) => {
    try {
      const updated = await api.setTouchControl(update);
      setDeviceState(updated);
    } catch (err) {
      setError(String(err));
    }
  };

  const handleUpdateAncCycle = async (
    anc: boolean,
    transparency: boolean,
    normal: boolean
  ) => {
    try {
      const updated = await api.setAncCycle(anc, transparency, normal);
      setDeviceState(updated);
    } catch (err) {
      setError(String(err));
    }
  };

  const handleUpdateSetting = async (setting: DeviceSettingUpdate) => {
    try {
      const updated = await api.setDeviceSetting(setting);
      setDeviceState(updated);
      if (setting.kind === "ldac") {
        window.setTimeout(() => refreshTelemetry(updated.mac), 1500);
      }
    } catch (err) {
      setError(String(err));
    }
  };

  const selectedDevice = devices.find((d) => d.mac === selectedMac) ?? null;

  return (
    <MotionConfig reducedMotion="user">
      <div className="app-shell">
        <TopBar
          devices={devices}
          selectedMac={selectedMac}
          selectedWired={selectedWired}
          wiredEqActive={wiredEqStatus.active}
          activeTab={activeTab}
          busy={busy || connecting}
          onSelectDevice={handleSelectDevice}
          onSelectWired={handleSelectWired}
          onSelectTab={setActiveTab}
          onRefresh={handleRefresh}
        />

        {error && (
          <div className="banner-error" role="alert">
            <span>{error}</span>
            <button
              type="button"
              className="icon-btn"
              aria-label="Fechar aviso"
              onClick={() => setError(null)}
              style={{ width: 24, height: 24 }}
            >
              <X size={13} />
            </button>
          </div>
        )}

        <main className="workspace">
          {selectedWired ? (
            <>
              <WiredStagePanel
                model={selectedWired}
                sinks={audioSinks}
                selectedSink={selectedSink}
                eqStatus={wiredEqStatus}
                busy={busy}
                onSelectSink={handleSelectWiredSink}
                onToggleEq={handleToggleWiredEq}
              />

              <div className="content-column">
                <WiredEqualizerPanel
                  model={selectedWired}
                  active={wiredEqStatus.active}
                  onApply={handleApplyWiredEq}
                />
              </div>
            </>
          ) : (
            <>
              <HeadphoneStage3D
                selectedDevice={selectedDevice}
                deviceState={deviceState}
                telemetry={telemetry}
                connecting={connecting}
                onConnect={connectMac}
                onSetDefaultOutput={handleSetDefaultOutput}
              />

              <div className="content-column">
            {deviceState ? (
              <AnimatePresence mode="wait">
                {activeTab === "sound" && (
                  <motion.div
                    key="tab-sound"
                    style={{ display: "flex", flexDirection: "column", gap: 14 }}
                    initial={{ opacity: 0, y: 6, filter: "blur(3px)" }}
                    animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                    exit={{ opacity: 0, y: -4, filter: "blur(2px)" }}
                    transition={{ duration: 0.19, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <AmbientConsole
                      deviceState={deviceState}
                      onChangeAmbient={handleChangeAmbient}
                    />
                    <EqualizerPanel
                      model={deviceState.model}
                      eq={deviceState.eq}
                      officialPresets={officialPresets}
                      customProfiles={customProfiles}
                      onApplyEq={handleApplyEq}
                      onSaveCustom={handleSaveCustomEq}
                      onDeleteCustom={handleDeleteCustomEq}
                    />
                  </motion.div>
                )}

                {activeTab === "controls" && (
                  <motion.div
                    key="tab-controls"
                    style={{ display: "flex", flexDirection: "column", gap: 14 }}
                    initial={{ opacity: 0, y: 6, filter: "blur(3px)" }}
                    animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                    exit={{ opacity: 0, y: -4, filter: "blur(2px)" }}
                    transition={{ duration: 0.19, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <ControlsPanel
                      deviceState={deviceState}
                      onUpdateTouch={handleUpdateTouch}
                      onUpdateAncCycle={handleUpdateAncCycle}
                    />
                  </motion.div>
                )}

                {activeTab === "settings" && (
                  <motion.div
                    key="tab-settings"
                    style={{ display: "flex", flexDirection: "column", gap: 14 }}
                    initial={{ opacity: 0, y: 6, filter: "blur(3px)" }}
                    animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                    exit={{ opacity: 0, y: -4, filter: "blur(2px)" }}
                    transition={{ duration: 0.19, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <SettingsPanel
                      deviceState={deviceState}
                      telemetry={telemetry}
                      onUpdateSetting={handleUpdateSetting}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            ) : (
              <section className="panel empty-state">
                <h2 className="section-title">
                  {selectedDevice
                    ? `${selectedDevice.name} em espera`
                    : "Nenhum fone Soundcore pareado"}
                </h2>
                <p className="section-hint" style={{ margin: 0, maxWidth: 460 }}>
                  {selectedDevice
                    ? selectedDevice.bt_connected
                      ? "O enlace Bluetooth está ativo. Abra o canal de controle para ajustar ANC, equalizador e configurações."
                      : "Ligue o fone e clique abaixo para conectar pelo Bluetooth e carregar o perfil acústico."
                    : "Pareie sua Liberty 4 NC ou Life Q30 nas configurações de Bluetooth do sistema e clique em Atualizar."}
                </p>
                {selectedDevice && (
                  <button
                    type="button"
                    className="primary-btn"
                    disabled={connecting}
                    onClick={() => connectMac(selectedDevice.mac)}
                  >
                    <Bluetooth size={14} />
                    {connecting ? "Conectando..." : "Conectar e carregar configurações"}
                  </button>
                )}
              </section>
            )}
          </div>
            </>
          )}
        </main>
      </div>
    </MotionConfig>
  );
}

export default App;
