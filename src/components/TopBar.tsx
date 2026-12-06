import { AnimatePresence, motion } from "motion/react";
import { RefreshCw } from "lucide-react";
import { WIRED_HEADPHONES, type PairedDevice, type WiredModel } from "../types";

export type AppTab = "sound" | "controls" | "settings";

interface Props {
  devices: PairedDevice[];
  selectedMac: string | null;
  selectedWired: WiredModel | null;
  wiredEqActive: boolean;
  activeTab: AppTab;
  busy: boolean;
  onSelectDevice: (mac: string) => void;
  onSelectWired: (model: WiredModel) => void;
  onSelectTab: (tab: AppTab) => void;
  onRefresh: () => void;
}

const TABS: { id: AppTab; label: string }[] = [
  { id: "sound", label: "Som & EQ" },
  { id: "controls", label: "Controles" },
  { id: "settings", label: "Ajustes" },
];

export function TopBar({
  devices,
  selectedMac,
  selectedWired,
  wiredEqActive,
  activeTab,
  busy,
  onSelectDevice,
  onSelectWired,
  onSelectTab,
  onRefresh,
}: Props) {
  const connected = devices.filter((d) => d.bt_connected || d.rfcomm_connected);

  return (
    <header className="topbar">
      <div className="brand-group">
        <div className="brand-mark">
          <span className="brand-dot" aria-hidden="true" />
          <span>Sounddeck</span>
        </div>

        <nav className="device-pills" aria-label="Fones disponíveis">
          <AnimatePresence initial={false} mode="popLayout">
            {connected.map((dev) => {
              const isSelected = !selectedWired && dev.mac === selectedMac;
              const ledClass = dev.rfcomm_connected
                ? "online"
                : dev.bt_connected
                ? "bt-only"
                : "";
              const shortName = dev.name
                .replace(/^soundcore\s+/i, "")
                .replace(/^Life\s+/i, "Life ");

              return (
                <motion.button
                  key={dev.mac}
                  type="button"
                  layout
                  initial={{ opacity: 0, scale: 0.94, filter: "blur(4px)" }}
                  animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
                  exit={{ opacity: 0, scale: 0.96, filter: "blur(4px)" }}
                  transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
                  className={`device-pill ${isSelected ? "active" : ""}`}
                  onClick={() => onSelectDevice(dev.mac)}
                >
                  {isSelected && (
                    <motion.span
                      layoutId="active-device-pill"
                      className="device-pill-bg"
                      transition={{ type: "spring", stiffness: 460, damping: 38 }}
                    />
                  )}
                  <span className="device-pill-content">
                    <span className={`status-led ${ledClass}`} aria-hidden="true" />
                    <span>{shortName}</span>
                  </span>
                </motion.button>
              );
            })}
          </AnimatePresence>

          {connected.length > 0 && <span className="device-divider" aria-hidden="true" />}

          {WIRED_HEADPHONES.map((wh) => {
            const isSelected = selectedWired === wh.id;
            const ledClass = isSelected && wiredEqActive ? "bt-only" : "";
            return (
              <button
                key={wh.id}
                type="button"
                className={`device-pill wired ${isSelected ? "active" : ""}`}
                onClick={() => onSelectWired(wh.id)}
              >
                {isSelected && (
                  <motion.span
                    layoutId="active-device-pill"
                    className="device-pill-bg"
                    transition={{ type: "spring", stiffness: 460, damping: 38 }}
                  />
                )}
                <span className="device-pill-content">
                  <span className={`status-led ${ledClass}`} aria-hidden="true" />
                  <span>{wh.shortName}</span>
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="topbar-right">
        {selectedWired ? (
          <div className="wired-mode-pill mono">Cabeado · PipeWire EQ</div>
        ) : (
          <div className="tab-rail" role="tablist" aria-label="Seções de controle">
            {TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`tab-btn ${active ? "active" : ""}`}
                  onClick={() => onSelectTab(tab.id)}
                >
                  {active && (
                    <motion.span
                      layoutId="active-nav-tab"
                      className="tab-btn-bg"
                      transition={{ type: "spring", stiffness: 460, damping: 38 }}
                    />
                  )}
                  <span className="tab-btn-label">{tab.label}</span>
                </button>
              );
            })}
          </div>
        )}

        <button
          type="button"
          className="icon-btn"
          aria-label="Atualizar dispositivos e saídas"
          title="Atualizar dispositivos e saídas"
          disabled={busy}
          onClick={onRefresh}
        >
          <RefreshCw size={15} />
        </button>
      </div>
    </header>
  );
}
