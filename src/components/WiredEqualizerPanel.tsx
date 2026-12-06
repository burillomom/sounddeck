import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, FileUp, RotateCcw, Save, Trash2 } from "lucide-react";
import {
  autoEqProfilesFor,
  buildWiredAutoEq,
  parseParametricEqTxt,
  profileCurveSamples,
  WIRED_BAND_HZ,
  type AutoEqProfile,
  type AutoEqTarget,
} from "../autoeq";
import { SelectMenu, type SelectOption } from "./SelectMenu";
import type { WiredFilter, WiredModel } from "../types";

interface WiredSavedProfile {
  id: string;
  name: string;
  preamp: number;
  filters: WiredFilter[];
  bandsDb: number[];
}

interface Props {
  model: WiredModel;
  active: boolean;
  onApply: (preampDb: number, filters: WiredFilter[]) => void;
}

const BAND_LABELS_10 = ["62", "125", "250", "500", "1k", "2k", "4k", "8k", "12.5k", "16k"];
const SVG_W = 640;
const SVG_H = 185;
const PAD_L = 36;
const PAD_R = 18;
const PAD_T = 18;
const PAD_B = 18;
const PLOT_W = SVG_W - PAD_L - PAD_R;
const PLOT_H = SVG_H - PAD_T - PAD_B;
const MAX_DB = 12;

function bandX(idx: number): number {
  return PAD_L + (idx / 9) * PLOT_W;
}

function dbToY(db: number): number {
  const clamped = Math.max(-MAX_DB, Math.min(MAX_DB, db));
  return PAD_T + ((MAX_DB - clamped) / (2 * MAX_DB)) * PLOT_H;
}

function yToDb(y: number): number {
  const norm = (y - PAD_T) / PLOT_H;
  const db = MAX_DB - norm * (2 * MAX_DB);
  return Math.max(-MAX_DB, Math.min(MAX_DB, Math.round(db * 2) / 2));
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

function loadSavedProfiles(model: WiredModel): WiredSavedProfile[] {
  try {
    const raw = localStorage.getItem(`sounddeck.wired.profiles.${model}`);
    return raw ? (JSON.parse(raw) as WiredSavedProfile[]) : [];
  } catch {
    return [];
  }
}

function saveProfilesList(model: WiredModel, list: WiredSavedProfile[]) {
  try {
    localStorage.setItem(`sounddeck.wired.profiles.${model}`, JSON.stringify(list));
  } catch {
    /* non-fatal */
  }
}

export function WiredEqualizerPanel({ model, active, onApply }: Props) {
  const reducedMotion = useReducedMotion();
  const autoProfiles = useMemo(() => autoEqProfilesFor(model), [model]);
  const hasAuto = autoProfiles.length > 0;

  const [tab, setTab] = useState<"autoeq" | "manual">(hasAuto ? "autoeq" : "manual");
  const [selectedAutoId, setSelectedAutoId] = useState<string>(autoProfiles[0]?.id ?? "");
  const [autoTarget, setAutoTarget] = useState<AutoEqTarget>("jm1");
  const [intensity, setIntensity] = useState<number>(1);
  const [bands, setBands] = useState<number[]>(() => new Array(10).fill(0));
  const [displayBands, setDisplayBands] = useState<number[]>(() => new Array(10).fill(0));
  const [preamp, setPreamp] = useState<number>(0);
  const [parametricFilters, setParametricFilters] = useState<WiredFilter[] | null>(null);
  const [savedProfiles, setSavedProfiles] = useState<WiredSavedProfile[]>(() =>
    loadSavedProfiles(model)
  );
  const [selectedSavedId, setSelectedSavedId] = useState<string>("manual:current");
  const [savingOpen, setSavingOpen] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [importError, setImportError] = useState<string | null>(null);

  const [draggingBand, setDraggingBand] = useState<number | null>(null);
  const displayRef = useRef<number[]>(displayBands);
  const rafRef = useRef<number | null>(null);
  const debounceRef = useRef<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Reset per-headphone state when switching wired headphone
  useEffect(() => {
    const profs = autoEqProfilesFor(model);
    setTab(profs.length > 0 ? "autoeq" : "manual");
    setSelectedAutoId(profs[0]?.id ?? "");
    setSavedProfiles(loadSavedProfiles(model));
    setSelectedSavedId("manual:current");
    setImportError(null);
    const zeros = new Array(10).fill(0);
    setBands(zeros);
    setPreamp(0);
    setParametricFilters(null);
  }, [model]);

  useEffect(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (draggingBand !== null || reducedMotion) {
      displayRef.current = bands;
      setDisplayBands(bands);
      return;
    }
    const from = [...displayRef.current];
    const to = [...bands];
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / 210);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = from.map((a, i) => a + (to[i] - a) * eased);
      displayRef.current = next;
      setDisplayBands(next);
      if (t < 1) rafRef.current = window.requestAnimationFrame(step);
      else rafRef.current = null;
    };
    rafRef.current = window.requestAnimationFrame(step);
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, [bands, draggingBand, reducedMotion]);

  const scheduleApply = (nextPreamp: number, filters: WiredFilter[], immediate = false) => {
    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    if (immediate) {
      onApply(nextPreamp, filters);
      return;
    }
    debounceRef.current = window.setTimeout(() => {
      onApply(nextPreamp, filters);
    }, 90);
  };

  const applyManualBands = (nextBands: number[], immediate = false) => {
    const peak = Math.max(0, ...nextBands);
    const nextPreamp = peak > 0 ? -Math.round((peak + 0.5) * 10) / 10 : 0;
    const filters: WiredFilter[] = WIRED_BAND_HZ.map((fc, i) => ({
      filter_type: "PK",
      fc,
      gain: nextBands[i],
      q: 1.41,
    }));
    setBands(nextBands);
    setPreamp(nextPreamp);
    setParametricFilters(null);
    setSelectedSavedId("manual:current");
    scheduleApply(nextPreamp, filters, immediate);
  };

  const applyAutoProfile = (
    profile: AutoEqProfile,
    nextIntensity: number,
    nextTarget: AutoEqTarget,
    immediate: boolean
  ) => {
    setSelectedAutoId(profile.id);
    setIntensity(nextIntensity);
    setAutoTarget(nextTarget);
    const built = buildWiredAutoEq(profile, nextIntensity, nextTarget);
    setBands(built.bandsDb);
    setPreamp(built.preamp);
    setParametricFilters(built.filters);
    scheduleApply(built.preamp, built.filters, immediate);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseParametricEqTxt(text);
      const cleanName = file.name.replace(/\.txt$/i, "").slice(0, 32);
      const entry: WiredSavedProfile = {
        id: `imp-${Date.now()}`,
        name: cleanName,
        preamp: parsed.preamp,
        filters: parsed.filters,
        bandsDb: parsed.bandsDb,
      };
      const updated = [...savedProfiles, entry];
      setSavedProfiles(updated);
      saveProfilesList(model, updated);
      setSelectedSavedId(entry.id);
      setBands(parsed.bandsDb);
      setPreamp(parsed.preamp);
      setParametricFilters(parsed.filters);
      setTab("manual");
      setImportError(null);
      scheduleApply(parsed.preamp, parsed.filters, true);
    } catch (err) {
      setImportError(String(err));
    }
  };

  const selectedAuto = autoProfiles.find((p) => p.id === selectedAutoId) ?? null;
  const targetPath = useMemo(() => {
    if (!selectedAuto || tab !== "autoeq") return null;
    const pts = profileCurveSamples(selectedAuto, intensity, autoTarget);
    return pts
      .map((p, i) => `${i === 0 ? "M" : "L"} ${(PAD_L + (p.idx / 7) * PLOT_W).toFixed(1)} ${dbToY(p.db).toFixed(1)}`)
      .join(" ");
  }, [selectedAuto, intensity, autoTarget, tab]);

  const { line, area } = buildSplinePaths(displayBands);

  const selectOptions: SelectOption[] = [
    ...savedProfiles.map((p) => ({
      value: p.id,
      label: p.name,
      group: "Perfis salvos / importados",
    })),
    ...(selectedSavedId === "manual:current"
      ? [{ value: "manual:current", label: "Ajuste manual atual", group: "Manual" }]
      : []),
  ];

  return (
    <section className="panel section-card" aria-label="Equalizador PipeWire">
      <div className="section-head">
        <div>
          <h2 className="section-title">Equalizador PipeWire</h2>
          <span className="section-hint">
            10 bandas · ±12.0 dB · Preamp {preamp.toFixed(1)} dB
          </span>
        </div>

        {hasAuto && (
          <div className="seg-rail" role="tablist" aria-label="Modo do equalizador cabeado">
            {(
              [
                { id: "autoeq", label: "AutoEQ" },
                { id: "manual", label: "Manual & .txt" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                className={`seg-btn ${tab === t.id ? "active" : ""}`}
                onClick={() => setTab(t.id)}
              >
                {tab === t.id && (
                  <motion.span
                    layoutId="wired-eq-tab"
                    className="seg-btn-bg"
                    transition={{ type: "spring", stiffness: 480, damping: 40 }}
                  />
                )}
                <span className="seg-btn-label">{t.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,text/plain"
        style={{ display: "none" }}
        onChange={handleImportFile}
      />

      <AnimatePresence mode="wait" initial={false}>
        {tab === "autoeq" && hasAuto ? (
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
                const live = selected && active && parametricFilters !== null;
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className={`autoeq-card ${selected ? "selected" : ""}`}
                    onClick={() => applyAutoProfile(p, intensity, autoTarget, true)}
                  >
                    <span className="autoeq-card-top">
                      <span className="autoeq-source">{p.source}</span>
                      {live && (
                        <span className="autoeq-live mono">
                          <Check size={10} strokeWidth={3} /> ATIVO
                        </span>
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
                value={Math.round(intensity * 100)}
                aria-label="Intensidade da correção AutoEQ"
                style={{ ["--fill" as string]: `${intensity * 100}%` }}
                onChange={(e) => {
                  const v = Number(e.target.value) / 100;
                  if (selectedAuto) applyAutoProfile(selectedAuto, v, autoTarget, false);
                }}
              />
              <span className="autoeq-intensity-val mono">{Math.round(intensity * 100)}%</span>
              <div className="autoeq-target-row">
                <span className="autoeq-target mono">
                  alvo {autoTarget === "jm1" ? "JM-1 (New Meta)" : selectedAuto?.target ?? "Harman"}
                </span>
                <div className="autoeq-target-pills">
                  {(["jm1", "harman"] as AutoEqTarget[]).map((tgt) => (
                    <button
                      key={tgt}
                      type="button"
                      className={`target-chip mono ${autoTarget === tgt ? "active" : ""}`}
                      onClick={() => {
                        if (selectedAuto) applyAutoProfile(selectedAuto, intensity, tgt, true);
                      }}
                    >
                      {tgt === "jm1" ? "JM-1" : "Harman"}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="manual"
            className="eq-pane"
            initial={{ opacity: 0, y: 4, filter: "blur(3px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -2, filter: "blur(2px)" }}
            transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
          >
            <div className="eq-toolbar">
              <SelectMenu
                ariaLabel="Selecionar perfil salvo"
                value={selectedSavedId}
                minWidth={195}
                options={selectOptions}
                onChange={(val) => {
                  const found = savedProfiles.find((p) => p.id === val);
                  if (!found) return;
                  setSelectedSavedId(found.id);
                  setBands(found.bandsDb);
                  setPreamp(found.preamp);
                  setParametricFilters(found.filters);
                  scheduleApply(found.preamp, found.filters, true);
                }}
              />

              {selectedSavedId !== "manual:current" && (
                <button
                  type="button"
                  className="icon-btn"
                  title="Excluir perfil"
                  aria-label="Excluir perfil"
                  onClick={() => {
                    const updated = savedProfiles.filter((p) => p.id !== selectedSavedId);
                    setSavedProfiles(updated);
                    saveProfilesList(model, updated);
                    setSelectedSavedId("manual:current");
                  }}
                >
                  <Trash2 size={14} />
                </button>
              )}

              <button
                type="button"
                className="pill-action"
                onClick={() => fileInputRef.current?.click()}
              >
                <FileUp size={12} style={{ display: "inline", marginRight: 5, verticalAlign: -1 }} />
                Importar .txt
              </button>

              {savingOpen ? (
                <form
                  className="save-inline"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!profileName.trim()) return;
                    const filters =
                      parametricFilters ??
                      WIRED_BAND_HZ.map((fc, i) => ({
                        filter_type: "PK" as const,
                        fc,
                        gain: bands[i],
                        q: 1.41,
                      }));
                    const entry: WiredSavedProfile = {
                      id: `usr-${Date.now()}`,
                      name: profileName.trim(),
                      preamp,
                      filters,
                      bandsDb: [...bands],
                    };
                    const updated = [...savedProfiles, entry];
                    setSavedProfiles(updated);
                    saveProfilesList(model, updated);
                    setSelectedSavedId(entry.id);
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
                  Salvar
                </button>
              )}

              <button
                type="button"
                className="icon-btn"
                title="Zerar equalizador"
                aria-label="Zerar equalizador"
                onClick={() => applyManualBands(new Array(10).fill(0), true)}
              >
                <RotateCcw size={14} />
              </button>
            </div>
            {importError && <div className="wired-import-err">{importError}</div>}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="eq-graph-wrap">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          className="eq-svg"
          onPointerMove={(e) => {
            if (draggingBand === null || !svgRef.current) return;
            const rect = svgRef.current.getBoundingClientRect();
            const y = ((e.clientY - rect.top) / rect.height) * SVG_H;
            const next = [...bands];
            next[draggingBand] = yToDb(y);
            applyManualBands(next, false);
          }}
          onPointerUp={() => setDraggingBand(null)}
          onPointerCancel={() => setDraggingBand(null)}
        >
          <defs>
            <linearGradient id="wired-eq-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#4CA6FF" stopOpacity="0.26" />
              <stop offset="50%" stopColor="#4CA6FF" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#E6AB4C" stopOpacity="0.16" />
            </linearGradient>
          </defs>

          {[12, 6, 0, -6, -12].map((db) => {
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

          {BAND_LABELS_10.map((_, idx) => (
            <line
              key={idx}
              x1={bandX(idx)}
              y1={PAD_T}
              x2={bandX(idx)}
              y2={SVG_H - PAD_B}
              stroke="rgba(255,255,255,0.04)"
            />
          ))}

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

          <path d={area} fill="url(#wired-eq-grad)" />
          <path d={line} fill="none" stroke="#4CA6FF" strokeWidth="2.3" strokeLinecap="round" />

          {displayBands.map((db, idx) => {
            const cx = bandX(idx);
            const cy = dbToY(db);
            const isActive = draggingBand === idx;
            return (
              <g
                key={idx}
                style={{ cursor: "ns-resize" }}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  (e.currentTarget as unknown as Element).setPointerCapture?.(e.pointerId);
                  setDraggingBand(idx);
                }}
              >
                <circle cx={cx} cy={cy} r={14} fill="transparent" />
                <circle
                  cx={cx}
                  cy={cy}
                  r={isActive ? 6.5 : 4.8}
                  fill={isActive ? "#FFFFFF" : "#101216"}
                  stroke="#4CA6FF"
                  strokeWidth="2.2"
                />
              </g>
            );
          })}
        </svg>

        <div className="eq-faders cols-10">
          {bands.map((db, idx) => {
            const visualDb = displayBands[idx] ?? db;
            const pctTop = ((MAX_DB - visualDb) / (2 * MAX_DB)) * 100;
            return (
              <div key={BAND_LABELS_10[idx]} className="eq-band-col">
                <span className={`eq-band-db mono ${Math.abs(db) > 0.05 ? "nonzero" : ""}`}>
                  {formatDb(db)}
                </span>
                <div
                  className="eq-slider-track"
                  role="slider"
                  aria-label={`Banda ${BAND_LABELS_10[idx]} Hz`}
                  aria-valuemin={-MAX_DB}
                  aria-valuemax={MAX_DB}
                  aria-valuenow={db}
                  tabIndex={0}
                  onPointerDown={(e) => {
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setDraggingBand(idx);
                    const rect = e.currentTarget.getBoundingClientRect();
                    const norm = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
                    const nextDb = Math.round((MAX_DB - norm * 2 * MAX_DB) * 2) / 2;
                    const next = [...bands];
                    next[idx] = nextDb;
                    applyManualBands(next, false);
                  }}
                  onPointerMove={(e) => {
                    if (draggingBand !== idx) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const norm = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
                    const nextDb = Math.round((MAX_DB - norm * 2 * MAX_DB) * 2) / 2;
                    const next = [...bands];
                    next[idx] = nextDb;
                    applyManualBands(next, false);
                  }}
                  onPointerUp={() => setDraggingBand(null)}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowUp") {
                      const next = [...bands];
                      next[idx] = Math.min(MAX_DB, db + 0.5);
                      applyManualBands(next, true);
                    }
                    if (e.key === "ArrowDown") {
                      const next = [...bands];
                      next[idx] = Math.max(-MAX_DB, db - 0.5);
                      applyManualBands(next, true);
                    }
                  }}
                >
                  <div className="eq-slider-rail">
                    <div className="eq-slider-zero" />
                    <div className="eq-slider-knob" style={{ top: `${pctTop}%` }} />
                  </div>
                </div>
                <span className="eq-band-freq mono">{BAND_LABELS_10[idx]}</span>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
