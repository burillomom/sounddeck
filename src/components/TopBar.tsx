import { AnimatePresence, motion } from "motion/react";
import { RefreshCw } from "lucide-react";
import type { PairedDevice } from "../types";

export type AppTab = "sound" | "controls" | "settings";

interface Props {
  devices: PairedDevice[];
  selectedMac: string | null;
  activeTab: AppTab;
  busy: boolean;
  onSelectDevice: (mac: string) => void;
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
  activeTab,
  busy,
  onSelectDevice,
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

        <nav className="device-pills" aria-label="Fones conectados">
          <AnimatePresence initial={false} mode="popLayout">
            {connected.length === 0 && (
              <motion.span
                key="empty"
                className="device-empty"
                initial={{ opacity: 0, filter: "blur(4px)" }}
                animate={{ opacity: 1, filter: "blur(0px)" }}
                exit={{ opacity: 0, filter: "blur(4px)" }}
                transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
              >
                <span className="status-led" aria-hidden="true" />
                Nenhum fone conectado
              </motion.span>
            )}
          {connected.map((dev) => {
            const isSelected = dev.mac === selectedMac;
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
        </nav>
      </div>

      <div className="topbar-right">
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

        <button
          type="button"
          className="icon-btn"
          aria-label="Atualizar estado do fone"
          title="Atualizar estado do fone"
          disabled={busy}
          onClick={onRefresh}
        >
          <RefreshCw size={15} />
        </button>
      </div>
    </header>
  );
}
