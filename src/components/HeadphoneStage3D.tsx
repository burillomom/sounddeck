import { ProductStageVisual } from "./ProductStageVisual";
import { Bluetooth, Zap, Volume2 } from "lucide-react";
import type { AudioTelemetry, DeviceState, PairedDevice } from "../types";

interface Props {
  selectedDevice: PairedDevice | null;
  deviceState: DeviceState | null;
  telemetry: AudioTelemetry | null;
  connecting: boolean;
  onConnect: (mac: string) => void;
  onSetDefaultOutput: (mac: string) => void;
}

function levelToPct(level: number): number {
  return Math.max(0, Math.min(5, level)) * 20;
}

export function HeadphoneStage3D({
  selectedDevice,
  deviceState,
  telemetry,
  connecting,
  onConnect,
  onSetDefaultOutput,
}: Props) {
  const activeModel = deviceState?.model ?? selectedDevice?.model ?? "liberty4_nc";
  const isConnected = Boolean(deviceState);

  const modeClass = !isConnected
    ? "mode-standby"
    : deviceState?.ambient.mode === "anc"
    ? "mode-anc"
    : deviceState?.ambient.mode === "transparency"
    ? "mode-transparency"
    : "mode-normal";

  const codecLabel = telemetry?.codec ? telemetry.codec.toUpperCase() : null;
  const isLdac = codecLabel === "LDAC";
  const sampleRateMatch = telemetry?.sample_spec?.match(/(\d+)\s*Hz/i);
  const sampleRateKhz = sampleRateMatch ? `${Math.round(Number(sampleRateMatch[1]) / 1000)} kHz` : null;

  return (
    <aside className="panel stage-panel" aria-label="Painel do dispositivo">
      <div className="stage-header">
        <div>
          <h1 className="stage-title">
            {deviceState?.name ?? selectedDevice?.name ?? "Nenhum fone pareado"}
          </h1>
          <div className="stage-subtitle mono">
            {deviceState
              ? `FW ${deviceState.firmware_left}${deviceState.firmware_case ? ` · Case ${deviceState.firmware_case}` : ""}`
              : selectedDevice
              ? selectedDevice.bt_connected
                ? "Bluetooth ativo · aguardando canal de controle"
                : "Em espera · Bluetooth desconectado"
              : "Pareie um fone Soundcore no sistema"}
          </div>
        </div>
        {(deviceState || selectedDevice) && (
          <span className="model-badge mono">
            {deviceState?.model_code ?? selectedDevice?.model_code}
          </span>
        )}
      </div>

      {/* Official product showcase with spring parallax & mode aura */}
      <ProductStageVisual model={activeModel} standby={!isConnected} modeClass={modeClass} />

      {/* Hardware Telemetry & Audio Codec Dock */}
      <div className="telemetry-dock">
        {deviceState ? (
          deviceState.capabilities.has_tws_battery ? (
            <div className="battery-grid cols-3">
              <BatteryCell
                label="E"
                level={deviceState.battery.left_level}
                charging={deviceState.battery.left_charging}
              />
              <BatteryCell
                label="D"
                level={deviceState.battery.right_level}
                charging={deviceState.battery.right_charging}
              />
              <BatteryCell
                label="Estojo"
                level={deviceState.battery.case_level ?? 0}
                charging={false}
                muted={deviceState.battery.case_level === null}
              />
            </div>
          ) : (
            <div className="battery-grid cols-1">
              <BatteryCell
                label="Bateria do fone"
                level={deviceState.battery.single_level}
                charging={deviceState.battery.single_charging}
              />
            </div>
          )
        ) : (
          selectedDevice && (
            <button
              type="button"
              className="primary-btn"
              disabled={connecting}
              onClick={() => onConnect(selectedDevice.mac)}
            >
              <Bluetooth size={14} />
              {connecting ? "Conectando ao fone..." : "Conectar fone"}
            </button>
          )
        )}

        {/* PipeWire Codec Plaque */}
        {selectedDevice && (
          <div className={`codec-plaque ${isLdac ? "hires" : ""}`}>
            <div className="codec-meta">
              <span className="codec-title mono">
                <Volume2 size={13} />
                {codecLabel
                  ? `${isLdac ? "HI-RES · " : ""}${codecLabel}${sampleRateKhz ? ` · ${sampleRateKhz}` : ""}`
                  : "Áudio BT inativo"}
              </span>
              <span className="codec-sub">
                {telemetry?.sink_name
                  ? telemetry.is_default_sink
                    ? "Saída padrão do sistema"
                    : "Outra saída está ativa no PipeWire"
                  : "Conecte o áudio A2DP para monitorar o codec"}
              </span>
            </div>

            {telemetry?.sink_name && !telemetry.is_default_sink && (
              <button
                type="button"
                className="pill-action"
                onClick={() => onSetDefaultOutput(selectedDevice.mac)}
              >
                Usar saída
              </button>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}

function BatteryCell({
  label,
  level,
  charging,
  muted,
}: {
  label: string;
  level: number;
  charging: boolean;
  muted?: boolean;
}) {
  const pct = levelToPct(level);
  const fillClass = charging ? "charging" : level <= 1 && !muted ? "low" : "";

  return (
    <div className="bat-cell">
      <div className="bat-row">
        <span>{label}</span>
        <span className="bat-pct mono">
          {charging && <Zap size={10} style={{ display: "inline", marginRight: 2 }} />}
          {muted ? "—" : `${pct}%`}
        </span>
      </div>
      <div className="bat-track">
        <div
          className={`bat-fill ${fillClass}`}
          style={{ width: muted ? "0%" : `${pct}%` }}
        />
      </div>
    </div>
  );
}
