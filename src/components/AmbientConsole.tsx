import { AnimatePresence, motion } from "motion/react";
import { Shield, Radio, Waves, Wind } from "lucide-react";
import type {
  AmbientMode,
  AncAutomationMode,
  DeviceState,
  Q30AncScene,
  TransparencyMode,
} from "../types";
import { TRANSPORT_SCENES } from "../types";
import type { SetAmbientParams } from "../api";

interface Props {
  deviceState: DeviceState;
  onChangeAmbient: (params: SetAmbientParams) => void;
}

const MODES: { id: AmbientMode; label: string; icon: typeof Shield }[] = [
  { id: "anc", label: "Cancelamento", icon: Shield },
  { id: "normal", label: "Normal", icon: Radio },
  { id: "transparency", label: "Transparência", icon: Waves },
];

export function AmbientConsole({ deviceState, onChangeAmbient }: Props) {
  const { ambient, capabilities } = deviceState;

  const update = (patch: Partial<SetAmbientParams>) => {
    onChangeAmbient({
      mode: patch.mode ?? ambient.mode,
      anc_automation: patch.anc_automation ?? ambient.anc_automation,
      anc_manual_level: patch.anc_manual_level ?? ambient.anc_manual_level,
      transparency_mode: patch.transparency_mode ?? ambient.transparency_mode,
      wind_noise_suppression: patch.wind_noise_suppression ?? ambient.wind_noise_suppression,
      environment_detection: patch.environment_detection ?? ambient.environment_detection,
      transport_scene: patch.transport_scene ?? ambient.transport_scene,
      q30_scene: patch.q30_scene ?? ambient.q30_scene,
    });
  };

  return (
    <section className="panel section-card" aria-label="Controle de som ambiente">
      <div className="section-head">
        <h2 className="section-title">Som ambiente</h2>
        <span className="section-hint">
          {ambient.mode === "anc"
            ? capabilities.has_adaptive_anc
              ? ambient.anc_automation === "adaptive"
                ? `ANC adaptativo · nível ${ambient.anc_auto_level || ambient.anc_manual_level}/5`
                : ambient.anc_automation === "manual"
                ? `ANC manual · nível ${ambient.anc_manual_level}/5`
                : "ANC modo transporte"
              : `ANC · ${
                  ambient.q30_scene === "transport"
                    ? "Transporte"
                    : ambient.q30_scene === "outdoor"
                    ? "Exterior"
                    : "Interior"
                }`
            : ambient.mode === "transparency"
            ? ambient.transparency_mode === "vocal_mode" && capabilities.has_transparency_modes
              ? "Transparência · foco vocal"
              : "Transparência total"
            : "Isolamento passivo"}
        </span>
      </div>

      {/* 3-Way Machined Mode Selector */}
      <div className="segmented" role="group" aria-label="Modo de som ambiente">
        {MODES.map(({ id, label, icon: Icon }) => {
          const active = ambient.mode === id;
          const pillTone = id === "anc" ? "anc" : id === "transparency" ? "transparency" : "";
          return (
            <button
              key={id}
              type="button"
              className={`seg-btn ${active ? "active" : ""}`}
              onClick={() => update({ mode: id })}
            >
              {active && (
                <motion.span
                  layoutId="ambient-mode-pill"
                  className={`seg-pill ${pillTone}`}
                  transition={{ type: "spring", stiffness: 440, damping: 36 }}
                />
              )}
              <span className="seg-label">
                <Icon size={14} />
                <span>{label}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Contextual sub-panel per active mode & device capability */}
      <AnimatePresence mode="wait">
        {ambient.mode === "anc" && (
          <motion.div
            key="sub-anc"
            className="ambient-sub"
            initial={{ opacity: 0, y: 6, filter: "blur(3px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -4, filter: "blur(2px)" }}
            transition={{ duration: 0.19, ease: [0.22, 1, 0.36, 1] }}
          >
            {capabilities.has_adaptive_anc ? (
              <>
                <div className="chip-row" role="group" aria-label="Tipo de cancelamento">
                  {(
                    [
                      { id: "adaptive", label: "Adaptativo" },
                      { id: "manual", label: "Manual" },
                      { id: "transportation", label: "Transporte" },
                    ] as { id: AncAutomationMode; label: string }[]
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`chip-btn ${ambient.anc_automation === item.id ? "active" : ""}`}
                      onClick={() => update({ anc_automation: item.id })}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                {ambient.anc_automation === "adaptive" && (
                  <div className="inline-toggle-row">
                    <div>
                      <div className="setting-name">Detecção automática de ambiente</div>
                      <div className="setting-desc">
                        Ajusta a intensidade do ANC conforme o ruído ao redor
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={ambient.environment_detection}
                      aria-label="Detecção automática de ambiente"
                      className={`switch ${ambient.environment_detection ? "on" : ""}`}
                      onClick={() =>
                        update({ environment_detection: !ambient.environment_detection })
                      }
                    >
                      <span className="switch-thumb" />
                    </button>
                  </div>
                )}

                {ambient.anc_automation === "manual" && (
                  <div>
                    <div className="setting-desc" style={{ marginBottom: 6 }}>
                      Intensidade manual (1 suave — 5 máximo)
                    </div>
                    <div className="detent-row" role="group" aria-label="Nível manual do ANC">
                      {[1, 2, 3, 4, 5].map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          className={`detent-btn ${ambient.anc_manual_level === lvl ? "active" : ""}`}
                          onClick={() => update({ anc_manual_level: lvl })}
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {ambient.anc_automation === "transportation" && (
                  <div className="chip-row" role="group" aria-label="Cenário de transporte">
                    {TRANSPORT_SCENES.map((scene) => (
                      <button
                        key={scene.id}
                        type="button"
                        className={`chip-btn ${ambient.transport_scene === scene.id ? "active" : ""}`}
                        onClick={() => update({ transport_scene: scene.id })}
                      >
                        {scene.label}
                      </button>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div>
                <div className="setting-desc" style={{ marginBottom: 6 }}>
                  Perfil acústico do Life Q30
                </div>
                <div className="chip-row" role="group" aria-label="Cenário ANC do Life Q30">
                  {(
                    [
                      { id: "transport", label: "Transporte" },
                      { id: "outdoor", label: "Exterior" },
                      { id: "indoor", label: "Interior" },
                    ] as { id: Q30AncScene; label: string }[]
                  ).map((scene) => (
                    <button
                      key={scene.id}
                      type="button"
                      className={`chip-btn ${ambient.q30_scene === scene.id ? "active" : ""}`}
                      onClick={() => update({ q30_scene: scene.id })}
                    >
                      {scene.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {capabilities.has_wind_suppression && (
              <div className="inline-toggle-row" style={{ paddingTop: 4, borderTop: "1px solid var(--border-subtle)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <Wind size={14} color="var(--ink-secondary)" />
                  <div>
                    <div className="setting-name">
                      Redução de ruído do vento
                      {ambient.wind_detected && (
                        <span className="mono" style={{ marginLeft: 8, fontSize: 10.5, color: "var(--accent-sapphire)" }}>
                          vento detectado
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={ambient.wind_noise_suppression}
                  aria-label="Redução de ruído do vento"
                  className={`switch ${ambient.wind_noise_suppression ? "on" : ""}`}
                  onClick={() =>
                    update({ wind_noise_suppression: !ambient.wind_noise_suppression })
                  }
                >
                  <span className="switch-thumb" />
                </button>
              </div>
            )}
          </motion.div>
        )}

        {ambient.mode === "transparency" &&
          (capabilities.has_transparency_modes || capabilities.has_wind_suppression) && (
            <motion.div
              key="sub-trans"
              className="ambient-sub"
              initial={{ opacity: 0, y: 6, filter: "blur(3px)" }}
              animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -4, filter: "blur(2px)" }}
              transition={{ duration: 0.19, ease: [0.22, 1, 0.36, 1] }}
            >
              {capabilities.has_transparency_modes && (
                <div className="chip-row" role="group" aria-label="Modo de transparência">
                  {(
                    [
                      { id: "fully_transparent", label: "Totalmente transparente" },
                      { id: "vocal_mode", label: "Modo vocal" },
                    ] as { id: TransparencyMode; label: string }[]
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`chip-btn amber ${ambient.transparency_mode === item.id ? "active" : ""}`}
                      onClick={() => update({ transparency_mode: item.id })}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}

              {capabilities.has_wind_suppression && (
                <div className="inline-toggle-row">
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <Wind size={14} color="var(--ink-secondary)" />
                    <div className="setting-name">Redução de ruído do vento</div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={ambient.wind_noise_suppression}
                    aria-label="Redução de ruído do vento na transparência"
                    className={`switch amber ${ambient.wind_noise_suppression ? "on" : ""}`}
                    onClick={() =>
                      update({ wind_noise_suppression: !ambient.wind_noise_suppression })
                    }
                  >
                    <span className="switch-thumb" />
                  </button>
                </div>
              )}
            </motion.div>
          )}
      </AnimatePresence>
    </section>
  );
}
