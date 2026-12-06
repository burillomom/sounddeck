import { Power, Volume2 } from "lucide-react";
import { ProductStageVisual } from "./ProductStageVisual";
import { SelectMenu } from "./SelectMenu";
import {
  WIRED_HEADPHONES,
  type AudioSink,
  type WiredEqStatus,
  type WiredModel,
} from "../types";

interface Props {
  model: WiredModel;
  sinks: AudioSink[];
  selectedSink: string;
  eqStatus: WiredEqStatus;
  busy: boolean;
  onSelectSink: (sinkName: string) => void;
  onToggleEq: () => void;
}

export function WiredStagePanel({
  model,
  sinks,
  selectedSink,
  eqStatus,
  busy,
  onSelectSink,
  onToggleEq,
}: Props) {
  const info = WIRED_HEADPHONES.find((h) => h.id === model) ?? WIRED_HEADPHONES[0];
  const modeClass = eqStatus.active ? "mode-transparency" : "mode-normal";

  return (
    <aside className="panel stage-panel" aria-label="Painel do fone cabeado">
      <div className="stage-header">
        <div>
          <h1 className="stage-title">{info.name}</h1>
          <div className="stage-subtitle mono">{info.subtitle}</div>
        </div>
        <span className="model-badge mono">{info.badge}</span>
      </div>

      <ProductStageVisual model={model} standby={false} modeClass={modeClass} />

      <div className="telemetry-dock">
        <div className="wired-sink-row">
          <span className="wired-sink-label">Saída do sistema</span>
          <SelectMenu
            ariaLabel="Selecionar saída de áudio cabeada"
            align="left"
            minWidth={230}
            value={selectedSink}
            options={
              sinks.length > 0
                ? sinks.map((s) => ({
                    value: s.name,
                    label: s.description,
                  }))
                : [{ value: "", label: "Nenhuma saída encontrada" }]
            }
            disabled={sinks.length === 0}
            onChange={onSelectSink}
          />
        </div>

        <div className={`codec-dock ${eqStatus.active ? "ldac" : ""}`}>
          <div className="codec-meta">
            <span className="codec-title mono">
              <Volume2 size={14} style={{ display: "inline", marginRight: 6, verticalAlign: -2 }} />
              {eqStatus.active
                ? `PIPEWIRE EQ · ${eqStatus.filter_count} FILTROS`
                : "PIPEWIRE EQ · DESATIVADO"}
            </span>
            <span className="codec-sub">
              {eqStatus.active
                ? `Preamp ${eqStatus.preamp_db.toFixed(1)} dB · saída padrão ativa`
                : "Ative para equalizar o áudio do sistema"}
            </span>
          </div>

          <button
            type="button"
            className="pill-action"
            disabled={busy || !selectedSink}
            onClick={onToggleEq}
          >
            <Power size={12} style={{ display: "inline", marginRight: 5, verticalAlign: -1 }} />
            {eqStatus.active ? "Desativar" : "Ativar EQ"}
          </button>
        </div>
      </div>
    </aside>
  );
}
