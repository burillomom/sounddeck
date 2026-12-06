import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, RotateCcw, Save, Trash2 } from "lucide-react";
import { SelectMenu, type SelectOption } from "./SelectMenu";
import {
  autoEqProfilesFor,
  fitProfileToBands,
  profileCurveSamples,
  type AutoEqProfile,
  type AutoEqTarget,
} from "../autoeq";
import {
  BAND_LABELS,
  CUSTOM_EQ_PRESET_ID,
  type CustomEqProfile,
  type DeviceModel,
  type EqPreset,
  type EqState,
} from "../types";

interface Props {
  model: DeviceModel;
  eq: EqState;
  officialPresets: EqPreset[];
  customProfiles: CustomEqProfile[];
  onApplyEq: (presetId: number, bandsDb: number[]) => void;
  onSaveCustom: (name: string, bandsDb: number[]) => void;
  onDeleteCustom: (id: string) => void;
}

type EqTab = "autoeq" | "native";

interface AutoEqChoice {
  id: string;
  intensity: number;
  target?: AutoEqTarget;
}

function readAutoEqChoice(model: DeviceModel): AutoEqChoice | null {
  try {
    const raw = localStorage.getItem(`sounddeck.autoeq.${model}`);
    return raw ? (JSON.parse(raw) as AutoEqChoice) : null;
  } catch {
    return null;
  }
}

function readEqTab(): EqTab {
  return localStorage.getItem("sounddeck.eqTab") === "native" ? "native" : "autoeq";
}

const SVG_W = 640;
const SVG_H = 185;
const PAD_L = 34;
const PAD_R = 18;
const PAD_T = 18;
const PAD_B = 18;
const PLOT_W = SVG_W - PAD_L - PAD_R;
const PLOT_H = SVG_H - PAD_T - PAD_B;

function bandX(idx: number): number {
  return PAD_L + (idx / 7) * PLOT_W;
}

function dbToY(db: number): number {
  const clamped = Math.max(-6, Math.min(6, db));
  return PAD_T + ((6 - clamped) / 12) * PLOT_H;
}

function yToDb(y: number): number {
  const norm = (y - PAD_T) / PLOT_H;
  const db = 6 - norm * 12;
  const stepped = Math.round(db * 2) / 2; // crisp 0.5 dB steps
  return Math.max(-6, Math.min(6, stepped));
}

function buildSplinePaths(bands: number[]): { line: string; area: string } {
  const pts = bands.map((db, idx) => ({ x: bandX(idx), y: dbToY(db) }));
  const tension = 0.22;
  let line = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) * tension;
    const cp1y = p1.y + (p2.y - p0.y) * tension;
    const cp2x = p2.x - (p3.x - p1.x) * tension;
    const cp2y = p2.y - (p3.y - p1.y) * tension;
    line += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  const zeroY = dbToY(0).toFixed(1);
  const area = `${line} L ${pts[pts.length - 1].x.toFixed(1)} ${zeroY} L ${pts[0].x.toFixed(1)} ${zeroY} Z`;
  return { line, area };
}

function formatDb(v: number): string {
  const rounded = Math.round(v * 10) / 10;
  if (rounded > 0) return `+${rounded.toFixed(1)}`;
  if (rounded === 0) return "0.0";
  return rounded.toFixed(1);
}

function arraysMatch(a: number[], b: number[]): boolean {
  return a.length === 8 && b.length === 8 && a.every((v, i) => Math.abs(v - b[i]) < 0.06);
}

export function EqualizerPanel({
  model,
  eq,
  officialPresets,
  customProfiles,
  onApplyEq,
  onSaveCustom,
  onDeleteCustom,
}: Props) {
  const reducedMotion = useReducedMotion();
  const [eqTab, setEqTab] = useState<EqTab>(readEqTab);
  const autoProfiles = useMemo(() => autoEqProfilesFor(model), [model]);
  const [autoChoice, setAutoChoice] = useState<AutoEqChoice | null>(() =>
    readAutoEqChoice(model)
  );
  useEffect(() => {
    setAutoChoice(readAutoEqChoice(model));
  }, [model]);
  const [localBands, setLocalBands] = useState<number[]>(eq.bands_db);
  const [displayBands, setDisplayBands] = useState<number[]>(eq.bands_db);
  const displayBandsRef = useRef<number[]>(eq.bands_db);
  const rafRef = useRef<number | null>(null);
  const [draggingBand, setDraggingBand] = useState<number | null>(null);
  const [savingOpen, setSavingOpen] = useState(false);
  const [profileName, setProfileName] = useState("");
  const debounceRef = useRef<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (draggingBand === null) {
      setLocalBands(eq.bands_db);
    }
  }, [eq.bands_db, draggingBand]);

  useEffect(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    if (draggingBand !== null || reducedMotion) {
      displayBandsRef.current = localBands;
      setDisplayBands(localBands);
      return;
    }

    const from = [...displayBandsRef.current];
    const to = [...localBands];
    if (from.length === 8 && to.length === 8 && from.every((v, i) => Math.abs(v - to[i]) < 0.005)) {
      displayBandsRef.current = to;
      setDisplayBands(to);
      return;
    }

    const durationMs = 210;
    const start = performance.now();

    const step = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const interpolated = from.map((a, i) => a + (to[i] - a) * eased);
      displayBandsRef.current = interpolated;
      setDisplayBands(interpolated);
      if (t < 1) {
        rafRef.current = window.requestAnimationFrame(step);
      } else {
        displayBandsRef.current = to;
        setDisplayBands(to);
        rafRef.current = null;
      }
    };

    rafRef.current = window.requestAnimationFrame(step);
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [localBands, draggingBand, reducedMotion]);

  useEffect(() => {
    return () => {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
      }
    };
  }, []);

  const scheduleSend = (presetId: number, bands: number[], immediate = false) => {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    if (immediate) {
      onApplyEq(presetId, bands);
      return;
    }
    debounceRef.current = window.setTimeout(() => {
      onApplyEq(presetId, bands);
    }, 115);
  };

  const matchedCustom = customProfiles.find((c) => arraysMatch(c.bands_db, localBands));
  const selectedSelectValue = !eq.is_custom
    ? `official:${eq.preset_id}`
    : matchedCustom
    ? `custom:${matchedCustom.id}`
    : "custom:unsaved";

  const handleSelectPreset = (val: string) => {
    if (val.startsWith("official:")) {
      const id = Number(val.slice("official:".length));
      const found = officialPresets.find((p) => p.id === id);
      if (found) {
        setLocalBands([...found.bands_db]);
        scheduleSend(found.id, [...found.bands_db], true);
      }
    } else if (val.startsWith("custom:") && val !== "custom:unsaved") {
      const cid = val.slice("custom:".length);
      const found = customProfiles.find((c) => c.id === cid);
      if (found) {
        setLocalBands([...found.bands_db]);
        scheduleSend(CUSTOM_EQ_PRESET_ID, [...found.bands_db], true);
      }
    }
  };

  const updateBand = (index: number, db: number) => {
    setLocalBands((prev) => {
      const next = [...prev];
      next[index] = db;
      scheduleSend(CUSTOM_EQ_PRESET_ID, next, false);
      return next;
    });
  };

  const handleSvgPointer = (e: React.PointerEvent<SVGSVGElement>, bandIdx: number) => {
    if (!svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const y = ((e.clientY - rect.top) / rect.height) * SVG_H;
    updateBand(bandIdx, yToDb(y));
  };

  const handleTrackPointer = (e: React.PointerEvent<HTMLDivElement>, bandIdx: number) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const norm = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const db = Math.round((6 - norm * 12) * 2) / 2;
    updateBand(bandIdx, db);
  };

  const { line, area } = buildSplinePaths(displayBands);

  const selectedAuto: AutoEqProfile | null =
    autoProfiles.find((p) => p.id === autoChoice?.id) ?? null;
  const autoIntensity = autoChoice?.intensity ?? 1;
  const autoTarget: AutoEqTarget = autoChoice?.target ?? "jm1";
  const autoFit = useMemo(
    () => (selectedAuto ? fitProfileToBands(selectedAuto, autoIntensity, autoTarget) : null),
    [selectedAuto, autoIntensity, autoTarget]
  );
  const autoActive = Boolean(autoFit && eq.is_custom && arraysMatch(autoFit, localBands));
  const targetPath = useMemo(() => {
    if (!selectedAuto || eqTab !== "autoeq") return null;
    const pts = profileCurveSamples(selectedAuto, autoIntensity, autoTarget);
    return pts
      .map((p, i) => `${i === 0 ? "M" : "L"} ${bandX(p.idx).toFixed(1)} ${dbToY(p.db).toFixed(1)}`)
      .join(" ");
  }, [selectedAuto, autoIntensity, autoTarget, eqTab]);

  const persistChoice = (choice: AutoEqChoice) => {
    setAutoChoice(choice);
    try {
      localStorage.setItem(`sounddeck.autoeq.${model}`, JSON.stringify(choice));
    } catch {
      /* storage unavailable: non-fatal */
    }
  };

  const applyAuto = (
    profile: AutoEqProfile,
    intensity: number,
    target: AutoEqTarget,
    immediate: boolean
  ) => {
    persistChoice({ id: profile.id, intensity, target });
    const bands = fitProfileToBands(profile, intensity, target);
    setLocalBands(bands);
    scheduleSend(CUSTOM_EQ_PRESET_ID, bands, immediate);
  };

  const switchTab = (tab: EqTab) => {
    setEqTab(tab);
    try {
      localStorage.setItem("sounddeck.eqTab", tab);
    } catch {
      /* non-fatal */
    }
  };

  return (
    <section className="panel section-card" aria-label="Equalizador de 8 bandas">
      <div className="section-head">
        <div>
          <h2 className="section-title">Equalizador</h2>
          <span className="section-hint">8 bandas · ±6.0 dB direto no fone</span>
        </div>

        <div className="seg-rail" role="tablist" aria-label="Modo do equalizador">
          {(
            [
              { id: "autoeq", label: "AutoEQ" },
              { id: "native", label: "Nativos" },
            ] as { id: EqTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={eqTab === t.id}
              className={`seg-btn ${eqTab === t.id ? "active" : ""}`}
              onClick={() => switchTab(t.id)}
            >
              {eqTab === t.id && (
                <motion.span
                  layoutId="eq-tab-pill"
                  className="seg-btn-bg"
                  transition={{ type: "spring", stiffness: 480, damping: 40 }}
                />
              )}
              <span className="seg-btn-label">{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {eqTab === "autoeq" ? (
          <motion.div
            key="autoeq"
            className="eq-pane"
            initial={{ opacity: 0, y: 4, filter: "blur(3px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -2, filter: "blur(2px)" }}
            transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
          >
            <div className="autoeq-sources" role="radiogroup" aria-label="Medição AutoEQ">
              {autoProfiles.map((p) => {
                const selected = selectedAuto?.id === p.id;
                const live = selected && autoActive;
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`autoeq-card ${selected ? "selected" : ""}`}
                    onClick={() => applyAuto(p, autoIntensity, autoTarget, true)}
                  >
                    <span className="autoeq-card-top">
                      <span className="autoeq-source">{p.source}</span>
                      {live && (
                        <motion.span
                          className="autoeq-live mono"
                          initial={{ opacity: 0, scale: 0.9 }}
                          animate={{ opacity: 1, scale: 1 }}
                          transition={{ duration: 0.16 }}
                        >
                          <Check size={10} strokeWidth={3} /> ATIVO
                        </motion.span>
                      )}
                    </span>
                    <span className="autoeq-meta mono">
                      {p.rig}
                      {p.note ? ` · ${p.note}` : ""}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="autoeq-intensity">
              <span className="autoeq-intensity-label">Intensidade</span>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={Math.round(autoIntensity * 100)}
                disabled={!selectedAuto}
                aria-label="Intensidade da correção AutoEQ"
                style={{ ["--fill" as string]: `${autoIntensity * 100}%` }}
                onChange={(e) => {
                  const v = Number(e.target.value) / 100;
                  if (selectedAuto) applyAuto(selectedAuto, v, autoTarget, false);
                }}
              />
              <span className="autoeq-intensity-val mono">{Math.round(autoIntensity * 100)}%</span>
              <div className="autoeq-target-row">
                <span className="autoeq-target mono">
                  {selectedAuto
                    ? `alvo ${autoTarget === "jm1" ? "JM-1 (New Meta)" : selectedAuto.target}`
                    : "alvo padrão: JM-1 · escolha uma medição"}
                </span>
                <div className="autoeq-target-pills" role="group" aria-label="Curva alvo">
                  {(
                    [
                      { id: "jm1", label: "JM-1" },
                      { id: "harman", label: "Harman" },
                    ] as { id: AutoEqTarget; label: string }[]
                  ).map((tgt) => (
                    <button
                      key={tgt.id}
                      type="button"
                      className={`target-chip mono ${autoTarget === tgt.id ? "active" : ""}`}
                      onClick={() => {
                        if (selectedAuto) {
                          applyAuto(selectedAuto, autoIntensity, tgt.id, true);
                        } else {
                          persistChoice({
                            id: autoProfiles[0].id,
                            intensity: autoIntensity,
                            target: tgt.id,
                          });
                        }
                      }}
                    >
                      {tgt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="native"
            className="eq-pane"
            initial={{ opacity: 0, y: 4, filter: "blur(3px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -2, filter: "blur(2px)" }}
            transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
          >
        <div className="eq-toolbar">
          <SelectMenu
            ariaLabel="Selecionar preset de equalizador"
            value={selectedSelectValue}
            minWidth={190}
            options={[
              ...officialPresets.map(
                (p): SelectOption => ({
                  value: `official:${p.id}`,
                  label: p.name,
                  group: "Presets Soundcore",
                })
              ),
              ...customProfiles.map(
                (c): SelectOption => ({
                  value: `custom:${c.id}`,
                  label: c.name,
                  group: "Meus perfis",
                })
              ),
              ...(selectedSelectValue === "custom:unsaved"
                ? [
                    {
                      value: "custom:unsaved",
                      label: "Personalizado (atual)",
                      group: "Meus perfis",
                    },
                  ]
                : []),
            ]}
            onChange={handleSelectPreset}
          />

          {matchedCustom && (
            <button
              type="button"
              className="icon-btn"
              title={`Excluir perfil ${matchedCustom.name}`}
              aria-label={`Excluir perfil ${matchedCustom.name}`}
              onClick={() => onDeleteCustom(matchedCustom.id)}
            >
              <Trash2 size={14} />
            </button>
          )}

          {savingOpen ? (
            <form
              className="save-inline"
              onSubmit={(e) => {
                e.preventDefault();
                if (!profileName.trim()) return;
                onSaveCustom(profileName, localBands);
                setProfileName("");
                setSavingOpen(false);
              }}
            >
              <input
                type="text"
                className="text-input"
                placeholder="Nome do perfil..."
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                autoFocus
              />
              <button type="submit" className="pill-action">
                Salvar
              </button>
              <button
                type="button"
                className="pill-action"
                onClick={() => setSavingOpen(false)}
              >
                Cancelar
              </button>
            </form>
          ) : (
            <button
              type="button"
              className="pill-action"
              onClick={() => setSavingOpen(true)}
            >
              <Save size={12} style={{ display: "inline", marginRight: 5, verticalAlign: -1 }} />
              Salvar perfil
            </button>
          )}

          <button
            type="button"
            className="icon-btn"
            aria-label="Resetar para Soundcore Signature"
            title="Resetar para 0 dB"
            onClick={() => {
              const zeros = [0, 0, 0, 0, 0, 0, 0, 0];
              setLocalBands(zeros);
              scheduleSend(0, zeros, true);
            }}
          >
            <RotateCcw size={14} />
          </button>
        </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Interactive SVG Curve */}
      <div className="eq-graph-wrap">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          className="eq-svg"
          onPointerMove={(e) => {
            if (draggingBand !== null) handleSvgPointer(e, draggingBand);
          }}
          onPointerUp={() => setDraggingBand(null)}
          onPointerCancel={() => setDraggingBand(null)}
        >
          <defs>
            <linearGradient id="eq-area-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4CA6FF" stopOpacity="0.28" />
              <stop offset="50%" stopColor="#4CA6FF" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#E6AB4C" stopOpacity="0.16" />
            </linearGradient>
          </defs>

          {/* Horizontal dB grid lines */}
          {[6, 3, 0, -3, -6].map((db) => {
            const y = dbToY(db);
            const isZero = db === 0;
            return (
              <g key={db}>
                <line
                  x1={PAD_L}
                  y1={y}
                  x2={SVG_W - PAD_R}
                  y2={y}
                  stroke={isZero ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.05)"}
                  strokeDasharray={isZero ? undefined : "3 4"}
                />
                <text
                  x={PAD_L - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fill={isZero ? "var(--ink-secondary)" : "var(--ink-muted)"}
                  fontSize="10"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {db > 0 ? `+${db}` : db}
                </text>
              </g>
            );
          })}

          {/* Vertical frequency guides */}
          {BAND_LABELS.map((_, idx) => {
            const x = bandX(idx);
            return (
              <line
                key={idx}
                x1={x}
                y1={PAD_T}
                x2={x}
                y2={SVG_H - PAD_B}
                stroke="rgba(255,255,255,0.04)"
              />
            );
          })}

          {/* AutoEQ ideal response (pre-fit), dashed */}
          {targetPath && (
            <path
              d={targetPath}
              fill="none"
              stroke="rgba(230,171,76,0.55)"
              strokeWidth="1.3"
              strokeDasharray="4 4"
              strokeLinecap="round"
            />
          )}

          {/* Curve fill & stroke */}
          <path d={area} fill="url(#eq-area-grad)" />
          <path
            d={line}
            fill="none"
            stroke="#4CA6FF"
            strokeWidth="2.3"
            strokeLinecap="round"
          />

          {/* Interactive nodes */}
          {displayBands.map((db, idx) => {
            const cx = bandX(idx);
            const cy = dbToY(db);
            const active = draggingBand === idx;
            return (
              <g
                key={idx}
                style={{ cursor: "ns-resize" }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  (e.currentTarget as unknown as Element).setPointerCapture?.(e.pointerId);
                  setDraggingBand(idx);
                  handleSvgPointer(e as unknown as React.PointerEvent<SVGSVGElement>, idx);
                }}
              >
                <circle cx={cx} cy={cy} r={14} fill="transparent" />
                <circle
                  cx={cx}
                  cy={cy}
                  r={active ? 6.5 : 5}
                  fill={active ? "#FFFFFF" : "#101216"}
                  stroke="#4CA6FF"
                  strokeWidth="2.2"
                />
              </g>
            );
          })}
        </svg>

        {/* Machined vertical band faders */}
        <div className="eq-faders">
          {localBands.map((db, idx) => {
            const visualDb = displayBands[idx] ?? db;
            const pctTop = ((6 - visualDb) / 12) * 100;
            return (
              <div key={BAND_LABELS[idx]} className="eq-band-col">
                <span className={`eq-band-db mono ${Math.abs(db) > 0.05 ? "nonzero" : ""}`}>
                  {formatDb(db)}
                </span>
                <div
                  className="eq-slider-track"
                  role="slider"
                  aria-label={`Banda ${BAND_LABELS[idx]} Hz`}
                  aria-valuemin={-6}
                  aria-valuemax={6}
                  aria-valuenow={db}
                  tabIndex={0}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setDraggingBand(idx);
                    handleTrackPointer(e, idx);
                  }}
                  onPointerMove={(e) => {
                    if (draggingBand === idx) handleTrackPointer(e, idx);
                  }}
                  onPointerUp={() => setDraggingBand(null)}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowUp") updateBand(idx, Math.min(6, db + 0.5));
                    if (e.key === "ArrowDown") updateBand(idx, Math.max(-6, db - 0.5));
                  }}
                >
                  <div className="eq-slider-rail">
                    <div className="eq-slider-zero" />
                    <div
                      className="eq-slider-knob"
                      style={{ top: `${pctTop}%` }}
                    />
                  </div>
                </div>
                <span className="eq-band-freq mono">{BAND_LABELS[idx]}</span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
