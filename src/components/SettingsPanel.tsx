import type { AudioTelemetry, DeviceState } from "../types";
import { AUTO_POWER_OFF_LABELS } from "../types";
import type { DeviceSettingUpdate } from "../api";

interface Props {
  deviceState: DeviceState;
  telemetry: AudioTelemetry | null;
  onUpdateSetting: (setting: DeviceSettingUpdate) => void;
}

export function SettingsPanel({ deviceState, telemetry, onUpdateSetting }: Props) {
  const { settings, capabilities } = deviceState;

  return (
    <>
      {capabilities.has_ldac && (
        <section className="panel section-card" aria-label="Áudio e conexão">
          <div className="section-head">
            <h2 className="section-title">Áudio &amp; Conexão</h2>
            <span className="section-hint">Preferências de codec e rádio Bluetooth</span>
          </div>

          <SettingToggle
            name="Modo de qualidade LDAC"
            desc="Áudio sem fio Hi-Res até 990 kbps. Alterar reinicia a conexão Bluetooth e desativa Conexão Dupla."
            checked={settings.ldac}
            amber
            onToggle={() =>
              onUpdateSetting({ kind: "ldac", enabled: !settings.ldac })
            }
          />

          {capabilities.has_dual_connection && (
            <SettingToggle
              name="Conexão dupla (Multiponto)"
              desc="Mantém dois dispositivos pareados simultaneamente (incompatível com LDAC ativo)."
              checked={settings.dual_connection}
              onToggle={() =>
                onUpdateSetting({
                  kind: "dual_connection",
                  enabled: !settings.dual_connection,
                })
              }
            />
          )}

          {capabilities.has_gaming_mode && (
            <SettingToggle
              name="Modo Jogo (baixa latência)"
              desc="Reduz o atraso de áudio em jogos e vídeos às custas de alcance."
              checked={settings.gaming_mode}
              onToggle={() =>
                onUpdateSetting({
                  kind: "gaming_mode",
                  enabled: !settings.gaming_mode,
                })
              }
            />
          )}

          {capabilities.has_surround_3d && (
            <SettingToggle
              name="Som Surround 3D"
              desc="Amplia o palco espacial do fone."
              checked={settings.surround_3d}
              onToggle={() =>
                onUpdateSetting({
                  kind: "surround_3d",
                  enabled: !settings.surround_3d,
                })
              }
            />
          )}

          {capabilities.has_leaky_compensation && (
            <SettingToggle
              name="Compensação de vazamento"
              desc="Ajusta o áudio em tempo real para compensar frestas na vedação."
              checked={settings.leaky_compensation}
              onToggle={() =>
                onUpdateSetting({
                  kind: "leaky_compensation",
                  enabled: !settings.leaky_compensation,
                })
              }
            />
          )}

          {capabilities.has_sidetone && (
            <SettingToggle
              name="Sidetone em chamadas"
              desc="Permite ouvir sua própria voz de forma natural durante ligações."
              checked={settings.sidetone}
              onToggle={() =>
                onUpdateSetting({ kind: "sidetone", enabled: !settings.sidetone })
              }
            />
          )}
        </section>
      )}

      {(capabilities.has_wear_detection ||
        capabilities.has_hearing_protect ||
        capabilities.has_auto_power_off) && (
        <section className="panel section-card" aria-label="Conforto e proteção">
          <div className="section-head">
            <h2 className="section-title">Conforto &amp; Proteção</h2>
          </div>

          {capabilities.has_wear_detection && (
            <SettingToggle
              name="Detecção de uso"
              desc="Pausa e retoma a reprodução automaticamente ao tirar ou colocar os fones."
              checked={settings.wear_detection}
              onToggle={() =>
                onUpdateSetting({
                  kind: "wear_detection",
                  enabled: !settings.wear_detection,
                })
              }
            />
          )}

          {capabilities.has_hearing_protect && (
            <div className="setting-row" style={{ flexDirection: "column", alignItems: "stretch" }}>
              <div className="inline-toggle-row">
                <div className="setting-copy">
                  <span className="setting-name">Volume seguro</span>
                  <span className="setting-desc">
                    Limita o pico de pressão sonora no fone ({settings.hearing_protect_db} dB)
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.hearing_protect_enabled}
                  aria-label="Volume seguro"
                  className={`switch ${settings.hearing_protect_enabled ? "on" : ""}`}
                  onClick={() =>
                    onUpdateSetting({
                      kind: "hearing_protect",
                      enabled: !settings.hearing_protect_enabled,
                      db_limit: settings.hearing_protect_db,
                    })
                  }
                >
                  <span className="switch-thumb" />
                </button>
              </div>
              {settings.hearing_protect_enabled && (
                <div className="chip-row" style={{ marginTop: 8 }}>
                  {[80, 85, 90, 95, 100].map((db) => (
                    <button
                      key={db}
                      type="button"
                      className={`chip-btn mono ${settings.hearing_protect_db === db ? "active" : ""}`}
                      onClick={() =>
                        onUpdateSetting({
                          kind: "hearing_protect",
                          enabled: true,
                          db_limit: db,
                        })
                      }
                    >
                      {db} dB
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {capabilities.has_auto_power_off && (
            <div className="setting-row" style={{ flexDirection: "column", alignItems: "stretch" }}>
              <div className="inline-toggle-row">
                <div className="setting-copy">
                  <span className="setting-name">Desligamento automático</span>
                  <span className="setting-desc">
                    Desliga os fones após período sem conexão ou áudio
                  </span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.auto_power_off_enabled}
                  aria-label="Desligamento automático"
                  className={`switch ${settings.auto_power_off_enabled ? "on" : ""}`}
                  onClick={() =>
                    onUpdateSetting({
                      kind: "auto_power_off",
                      enabled: !settings.auto_power_off_enabled,
                      index: settings.auto_power_off_index,
                    })
                  }
                >
                  <span className="switch-thumb" />
                </button>
              </div>
              {settings.auto_power_off_enabled && (
                <div className="chip-row" style={{ marginTop: 8 }}>
                  {AUTO_POWER_OFF_LABELS.map((label, idx) => (
                    <button
                      key={label}
                      type="button"
                      className={`chip-btn mono ${settings.auto_power_off_index === idx ? "active" : ""}`}
                      onClick={() =>
                        onUpdateSetting({
                          kind: "auto_power_off",
                          enabled: true,
                          index: idx,
                        })
                      }
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {capabilities.has_prompt_tones && (
        <section className="panel section-card" aria-label="Tons e alertas">
          <div className="section-head">
            <h2 className="section-title">Tons &amp; Alertas</h2>
          </div>

          <SettingToggle
            name="Tom de toque"
            desc="Retorno sonoro ao acionar controles táteis no fone."
            checked={settings.touch_tone}
            onToggle={() =>
              onUpdateSetting({ kind: "touch_tone", enabled: !settings.touch_tone })
            }
          />
          <SettingToggle
            name="Bipe ao vestir (In-ear)"
            desc="Sinal sonoro discreto ao encaixar os fones no ouvido."
            checked={settings.in_ear_beep}
            onToggle={() =>
              onUpdateSetting({ kind: "in_ear_beep", enabled: !settings.in_ear_beep })
            }
          />
          <SettingToggle
            name="Alerta de bateria fraca"
            desc="Aviso sonoro quando a carga estiver próxima do fim."
            checked={settings.low_battery_alert}
            onToggle={() =>
              onUpdateSetting({
                kind: "low_battery_alert",
                enabled: !settings.low_battery_alert,
              })
            }
          />
        </section>
      )}

      <section className="panel section-card" aria-label="Informações de hardware">
        <div className="section-head">
          <h2 className="section-title">Hardware &amp; Telemetria</h2>
        </div>

        <div className="setting-row">
          <span className="setting-name">Modelo</span>
          <span className="mono section-hint">
            {deviceState.name} ({deviceState.model_code})
          </span>
        </div>
        <div className="setting-row">
          <span className="setting-name">Firmware</span>
          <span className="mono section-hint">
            {deviceState.firmware_right
              ? `L ${deviceState.firmware_left} · R ${deviceState.firmware_right}${
                  deviceState.firmware_case ? ` · Case ${deviceState.firmware_case}` : ""
                }`
              : deviceState.firmware_left}
          </span>
        </div>
        <div className="setting-row">
          <span className="setting-name">Serial / MAC</span>
          <span className="mono section-hint">
            {deviceState.serial} · {deviceState.mac}
          </span>
        </div>
        {telemetry?.codec && (
          <div className="setting-row">
            <span className="setting-name">Codec PipeWire</span>
            <span className="mono section-hint">
              {telemetry.codec.toUpperCase()} ({telemetry.sample_spec ?? "—"})
            </span>
          </div>
        )}
      </section>
    </>
  );
}

function SettingToggle({
  name,
  desc,
  checked,
  amber,
  onToggle,
}: {
  name: string;
  desc: string;
  checked: boolean;
  amber?: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="setting-row">
      <div className="setting-copy">
        <span className="setting-name">{name}</span>
        <span className="setting-desc">{desc}</span>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={name}
        className={`switch ${amber ? "amber" : ""} ${checked ? "on" : ""}`}
        onClick={onToggle}
      >
        <span className="switch-thumb" />
      </button>
    </div>
  );
}
