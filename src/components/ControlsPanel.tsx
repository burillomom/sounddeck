import type { DeviceState, TouchSlot } from "../types";
import { LIBERTY_4_NC_TOUCH_ACTIONS, TOUCH_ACTION_LABELS } from "../types";
import type { TouchControlUpdate } from "../api";
import { SelectMenu } from "./SelectMenu";

interface Props {
  deviceState: DeviceState;
  onUpdateTouch: (update: TouchControlUpdate) => void;
  onUpdateAncCycle: (anc: boolean, transparency: boolean, normal: boolean) => void;
}

const GESTURES: { key: "single" | "double" | "triple" | "long"; label: string }[] = [
  { key: "single", label: "1 toque" },
  { key: "double", label: "2 toques" },
  { key: "triple", label: "3 toques" },
  { key: "long", label: "Manter 2s" },
];

export function ControlsPanel({
  deviceState,
  onUpdateTouch,
  onUpdateAncCycle,
}: Props) {
  if (!deviceState.capabilities.has_touch_controls) {
    return (
      <section className="panel section-card" aria-label="Controles físicos do fone">
        <div className="section-head">
          <h2 className="section-title">Controles físicos · Life Q30</h2>
          <span className="section-hint">Botões dedicados na concha do fone</span>
        </div>
        <div className="setting-row">
          <div className="setting-copy">
            <span className="setting-name">Botão NC (concha esquerda)</span>
            <span className="setting-desc">
              Alterna entre Cancelamento de Ruído, Transparência e Normal
            </span>
          </div>
          <span className="model-badge mono">Hardware</span>
        </div>
        <div className="setting-row">
          <div className="setting-copy">
            <span className="setting-name">Sensor de toque (concha direita)</span>
            <span className="setting-desc">
              Segure 1 segundo para ativar o modo Transparência rápida durante conversas
            </span>
          </div>
          <span className="model-badge mono">Touch</span>
        </div>
        <div className="setting-row">
          <div className="setting-copy">
            <span className="setting-name">Volume + / Play / Volume −</span>
            <span className="setting-desc">
              Toque curto ajusta mídia; segure + ou − por 1 segundo para avançar ou voltar faixa
            </span>
          </div>
          <span className="model-badge mono">Botões</span>
        </div>
      </section>
    );
  }

  const { touch } = deviceState;

  const getSlot = (side: "left" | "right", gesture: "single" | "double" | "triple" | "long"): TouchSlot => {
    if (side === "left") {
      return gesture === "single"
        ? touch.left_single
        : gesture === "double"
        ? touch.left_double
        : gesture === "triple"
        ? touch.left_triple
        : touch.left_long;
    }
    return gesture === "single"
      ? touch.right_single
      : gesture === "double"
      ? touch.right_double
      : gesture === "triple"
      ? touch.right_triple
      : touch.right_long;
  };

  const renderEarbudColumn = (side: "left" | "right", title: string) => (
    <div className="control-col">
      <h3 className="control-col-title">{title}</h3>
      {GESTURES.map(({ key, label }) => {
        const slot = getSlot(side, key);
        return (
          <div key={key} className="gesture-row">
            <span className="gesture-name">{label}</span>
            <div className="gesture-actions">
              <SelectMenu
                ariaLabel={`${title} — ${label}`}
                disabled={!slot.enabled}
                value={String(slot.action)}
                minWidth={154}
                options={LIBERTY_4_NC_TOUCH_ACTIONS.map((actId) => ({
                  value: String(actId),
                  label: TOUCH_ACTION_LABELS[actId],
                }))}
                onChange={(val) =>
                  onUpdateTouch({
                    side,
                    gesture: key,
                    enabled: slot.enabled,
                    action: Number(val),
                    single_ear_enabled: slot.single_ear_enabled,
                    single_ear_action: slot.single_ear_action,
                  })
                }
              />

              <button
                type="button"
                role="switch"
                aria-checked={slot.enabled}
                aria-label={`Ativar ${label} (${title})`}
                className={`switch ${slot.enabled ? "on" : ""}`}
                onClick={() =>
                  onUpdateTouch({
                    side,
                    gesture: key,
                    enabled: !slot.enabled,
                    action: slot.action,
                    single_ear_enabled: slot.single_ear_enabled,
                    single_ear_action: slot.single_ear_action,
                  })
                }
              >
                <span className="switch-thumb" />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );

  const cycleCount =
    (touch.cycle_anc ? 1 : 0) +
    (touch.cycle_trans ? 1 : 0) +
    (touch.cycle_normal ? 1 : 0);

  return (
    <>
      <section className="panel section-card" aria-label="Controles por toque">
        <div className="section-head">
          <h2 className="section-title">Controles por toque</h2>
          <span className="section-hint">Aplicado diretamente na memória dos fones</span>
        </div>

        <div className="dual-grid">
          {renderEarbudColumn("left", "Lado esquerdo (L)")}
          {renderEarbudColumn("right", "Lado direito (R)")}
        </div>
      </section>

      <section className="panel section-card" aria-label="Ciclo de som ambiente">
        <div className="section-head">
          <h2 className="section-title">Ciclo do gesto "Som ambiente"</h2>
          <span className="section-hint">Escolha ao menos 2 modos para alternar no fone</span>
        </div>

        <div className="chip-row">
          <button
            type="button"
            className={`chip-btn ${touch.cycle_anc ? "active" : ""}`}
            disabled={touch.cycle_anc && cycleCount <= 2}
            onClick={() =>
              onUpdateAncCycle(!touch.cycle_anc, touch.cycle_trans, touch.cycle_normal)
            }
          >
            Cancelamento (ANC)
          </button>
          <button
            type="button"
            className={`chip-btn amber ${touch.cycle_trans ? "active" : ""}`}
            disabled={touch.cycle_trans && cycleCount <= 2}
            onClick={() =>
              onUpdateAncCycle(touch.cycle_anc, !touch.cycle_trans, touch.cycle_normal)
            }
          >
            Transparência
          </button>
          <button
            type="button"
            className={`chip-btn ${touch.cycle_normal ? "active" : ""}`}
            disabled={touch.cycle_normal && cycleCount <= 2}
            onClick={() =>
              onUpdateAncCycle(touch.cycle_anc, touch.cycle_trans, !touch.cycle_normal)
            }
          >
            Normal
          </button>
        </div>
      </section>
    </>
  );
}
