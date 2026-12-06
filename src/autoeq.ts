import type { AnyDeviceModel, WiredFilter } from "./types";

/**
 * AutoEQ (github.com/jaakkopasanen/AutoEq) parametric corrections, bundled
 * offline, and a least-squares fitter that maps them onto the headphone's own
 * 8-band hardware EQ (100 Hz … 12.8 kHz, ±6 dB). The correction then lives in
 * the earbuds/headphones themselves — works on any source, phone or PC.
 */

type FilterType = "PK" | "LSC" | "HSC";

export interface ParametricFilter {
  type: FilterType;
  fc: number;
  gain: number;
  q: number;
}

export type AutoEqTarget = "jm1" | "harman";

export interface AutoEqProfile {
  id: string;
  source: string;
  rig: string;
  note?: string;
  target: string;
  preamp: number;
  filters: ParametricFilter[];
  jm1Curve: number[];
}

export const JM1_GRID_HZ: number[] = [50.0, 57.43, 65.98, 75.79, 87.06, 100.0, 114.87, 131.95, 151.57, 174.11, 200.0, 229.74, 263.9, 303.14, 348.22, 400.0, 459.48, 527.8, 606.29, 696.44, 800.0, 918.96, 1055.61, 1212.57, 1392.88, 1600.0, 1837.92, 2111.21, 2425.15, 2785.76, 3200.0, 3675.83, 4222.43, 4850.29, 5571.52, 6400.0, 7351.67, 8444.85, 9700.59, 11143.05, 12800.0, 14703.34];

const f = (type: FilterType, fc: number, gain: number, q: number): ParametricFilter => ({
  type,
  fc,
  gain,
  q,
});

const LIBERTY_4_NC: AutoEqProfile[] = [
  {
    id: "l4nc-rtings",
    source: "Rtings",
    rig: "B&K 5128",
    target: "Harman in-ear",
    preamp: -2.5,
    filters: [
      f("LSC", 105, -6.6, 0.7),
      f("PK", 579, 2.4, 0.94),
      f("PK", 105, -2.1, 0.87),
      f("PK", 5504, -20.0, 0.77),
      f("PK", 4778, 17.4, 0.67),
      f("HSC", 10000, 2.4, 0.7),
      f("PK", 1229, 0.3, 2.48),
      f("PK", 45, 0.3, 2.07),
      f("PK", 258, -0.1, 1.5),
      f("PK", 71, -0.3, 2.62),
    ],
    jm1Curve: [-7.66, -7.72, -7.63, -7.22, -6.4, -5.21, -3.82, -2.46, -1.23, -0.21, 0.53, 1.0, 1.33, 1.65, 2.0, 2.29, 2.47, 2.35, 1.94, 1.09, 0.4, 0.11, -0.09, -0.37, -0.81, -1.2, -1.35, -1.16, -0.83, -0.62, -0.73, -1.44, -2.99, -5.16, -7.21, -8.23, -8.0, -6.55, -4.97, -5.28, -6.05, -4.7],
  },
  {
    id: "l4nc-dhrme",
    source: "DHRME",
    rig: "IEC 711",
    target: "Harman in-ear",
    preamp: -3.6,
    filters: [
      f("LSC", 105, -1.6, 0.7),
      f("PK", 2383, 4.0, 0.26),
      f("PK", 79, -4.7, 0.79),
      f("PK", 264, -1.8, 0.35),
      f("PK", 7369, -6.0, 1.88),
      f("HSC", 10000, -3.0, 0.7),
      f("PK", 4874, 1.1, 3.01),
      f("PK", 2945, -1.0, 3.83),
      f("PK", 89, -1.0, 6.0),
      f("PK", 8013, 1.3, 5.99),
    ],
    jm1Curve: [-9.94, -10.19, -10.53, -10.68, -10.76, -9.24, -7.29, -5.28, -4.14, -3.38, -2.93, -2.59, -2.24, -1.88, -1.45, -1.01, -0.79, -0.68, -0.5, -0.32, -0.17, -0.04, 0.05, 0.13, 0.17, 0.24, 0.38, 0.56, 0.64, 0.53, 0.15, -0.62, -1.81, -3.48, -5.7, -7.92, -9.05, -8.23, -5.24, -1.98, -0.82, -1.62],
  },
  {
    id: "l4nc-regan",
    source: "Regan Cipher",
    rig: "IEC 711",
    target: "Harman in-ear",
    preamp: -4.2,
    filters: [
      f("LSC", 105, 7.0, 0.7),
      f("PK", 67, -9.0, 0.52),
      f("PK", 2019, 3.2, 0.34),
      f("PK", 7385, -4.2, 1.35),
      f("PK", 1050, 0.3, 1.62),
      f("HSC", 10000, -3.6, 0.7),
      f("PK", 8367, 1.5, 3.78),
      f("PK", 4508, 0.9, 2.96),
      f("PK", 2899, -1.2, 3.33),
      f("PK", 1929, 0.5, 2.37),
    ],
    jm1Curve: [-6.55, -7.14, -7.63, -7.85, -7.64, -6.96, -5.95, -4.9, -3.95, -3.11, -2.48, -2.07, -1.7, -1.41, -1.15, -0.85, -0.5, -0.27, -0.17, -0.09, -0.03, -0.01, 0.02, -0.02, 0.01, -0.06, -0.12, -0.16, -0.24, -0.48, -0.98, -1.86, -3.22, -5.01, -7.03, -8.69, -9.36, -8.13, -5.03, -2.93, -3.33, -3.97],
  },
];

const LIFE_Q30: AutoEqProfile[] = [
  {
    id: "q30-oratory-anc-on",
    source: "oratory1990",
    rig: "GRAS 43AG",
    note: "ANC ligado",
    target: "Harman over-ear",
    preamp: -6.3,
    filters: [
      f("LSC", 105, -4.8, 0.7),
      f("PK", 121, -5.4, 0.9),
      f("PK", 567, 5.6, 0.83),
      f("PK", 3625, 5.9, 3.15),
      f("PK", 497, -9.2, 2.5),
      f("HSC", 10000, -9.5, 0.7),
      f("PK", 7428, 2.5, 1.17),
      f("PK", 2469, -1.2, 3.11),
      f("PK", 33, 1.2, 2.8),
      f("PK", 52, -1.0, 2.47),
    ],
    jm1Curve: [-9.5, -9.67, -9.47, -9.12, -8.82, -8.56, -8.2, -7.46, -6.07, -4.05, -1.97, -0.68, -0.48, -0.87, -1.41, -2.36, -4.28, -4.38, -1.75, -0.53, -0.65, -0.59, -0.52, -1.63, -2.3, -2.73, -3.26, -3.46, -2.86, -1.45, -0.17, -0.55, -2.43, -4.1, -4.91, -5.17, -5.05, -4.61, -5.56, -8.62, -11.07, -11.35],
  },
  {
    id: "q30-oratory-anc-off",
    source: "oratory1990",
    rig: "GRAS 43AG",
    note: "ANC desligado",
    target: "Harman over-ear",
    preamp: -6.5,
    filters: [
      f("LSC", 105, -10.9, 0.7),
      f("PK", 154, -8.0, 1.25),
      f("PK", 599, 6.2, 1.06),
      f("PK", 3620, 6.2, 2.5),
      f("PK", 96, -3.7, 2.94),
      f("HSC", 10000, -11.8, 0.7),
      f("PK", 6264, 2.8, 1.74),
      f("PK", 2136, -1.3, 2.17),
      f("PK", 55, 1.8, 3.71),
      f("PK", 37, -1.1, 2.44),
    ],
    jm1Curve: [-14.37, -13.65, -14.05, -15.07, -15.63, -15.18, -13.81, -12.5, -11.17, -9.29, -6.95, -4.63, -2.86, -1.6, -0.72, 0.26, 1.44, 2.43, 2.4, 1.47, 0.65, 0.19, -0.89, -2.64, -3.5, -4.05, -4.52, -4.38, -3.36, -1.69, -0.47, -1.01, -2.82, -4.33, -5.21, -6.02, -6.76, -7.22, -8.44, -11.0, -13.02, -13.22],
  },
  {
    id: "q30-rtings",
    source: "Rtings",
    rig: "B&K 5128",
    target: "Harman over-ear",
    preamp: -5.1,
    filters: [
      f("LSC", 105, -4.6, 0.7),
      f("PK", 1113, 5.0, 1.2),
      f("PK", 10000, -6.0, 0.89),
      f("PK", 123, -5.1, 1.29),
      f("PK", 4585, 5.6, 2.76),
      f("HSC", 10000, 0.5, 0.7),
      f("PK", 2336, -3.0, 3.0),
      f("PK", 1604, 2.6, 4.21),
      f("PK", 480, -2.1, 2.95),
      f("PK", 636, 2.0, 3.7),
    ],
    jm1Curve: [-10.61, -10.49, -10.13, -9.83, -9.64, -9.43, -9.12, -8.41, -7.02, -5.02, -3.03, -1.84, -1.73, -2.24, -2.82, -3.34, -3.82, -3.28, -1.88, -1.62, -1.7, -0.92, -0.28, -0.99, -0.71, -1.92, -3.68, -5.44, -6.32, -6.21, -5.55, -5.09, -5.35, -6.53, -8.69, -10.95, -12.4, -13.12, -13.75, -14.71, -14.82, -12.56],
  },
  {
    id: "q30-kuulokenurkka",
    source: "Kuulokenurkka",
    rig: "GRAS 45CA",
    target: "Harman over-ear",
    preamp: -6.2,
    filters: [
      f("LSC", 105, -5.5, 0.7),
      f("PK", 122, -5.4, 1.15),
      f("PK", 4664, 6.1, 2.11),
      f("PK", 710, 2.8, 0.97),
      f("PK", 520, -7.7, 4.72),
      f("HSC", 10000, -5.9, 0.7),
      f("PK", 8591, 3.2, 2.28),
      f("PK", 2582, -4.3, 3.4),
      f("PK", 3280, 3.7, 5.14),
      f("PK", 31, 1.0, 3.48),
    ],
    jm1Curve: [-4.34, -3.97, -3.42, -2.98, -2.67, -2.54, -2.48, -2.22, -1.37, 0.11, 1.66, 2.53, 2.39, 1.67, 0.9, -0.12, -2.64, -3.83, -0.68, 1.13, 0.72, 0.34, 0.2, 0.62, 0.4, -0.11, -1.04, -2.07, -2.32, -1.34, 0.31, 1.32, 1.06, -0.12, -1.61, -2.54, -2.32, -1.27, -1.29, -3.7, -5.46, -4.71],
  },
];


const TRN_CONCH: AutoEqProfile[] = [
  {
    id: "trn-conch-black",
    source: "Fahryst",
    rig: "IEC 711",
    note: "Bocal preto (Reference)",
    target: "Harman in-ear",
    preamp: -2.8,
    filters: [f("LSC", 105.0, 1.9, 0.7), f("PK", 674.0, 2.9, 0.91), f("PK", 143.0, -1.3, 0.99), f("PK", 2513.0, -2.4, 2.33), f("PK", 3446.0, 1.1, 3.59), f("HSC", 10000.0, -7.2, 0.7), f("PK", 5133.0, -1.7, 5.42), f("PK", 3937.0, 1.0, 4.66), f("PK", 7422.0, -1.3, 5.95), f("PK", 43.0, -0.1, 1.55)],
    jm1Curve: [-3.25, -3.17, -3.0, -2.78, -2.53, -2.23, -1.91, -1.55, -1.11, -0.6, -0.25, -0.01, 0.39, 0.78, 1.1, 1.39, 1.58, 1.64, 1.57, 1.35, 0.96, 0.41, -0.34, -1.26, -2.09, -2.69, -3.25, -3.6, -3.5, -2.96, -2.51, -2.93, -4.36, -6.07, -7.22, -7.9, -8.26, -7.24, -5.53, -6.07, -8.05, -8.11],
  },
  {
    id: "trn-conch-blue",
    source: "Fahryst",
    rig: "IEC 711",
    note: "Bocal azul (Transparency)",
    target: "Harman in-ear",
    preamp: -2.9,
    filters: [f("LSC", 105.0, 2.3, 0.7), f("PK", 662.0, 3.0, 0.84), f("PK", 2400.0, -3.3, 2.9), f("PK", 139.0, -1.2, 1.01), f("PK", 5281.0, -3.0, 5.33), f("HSC", 10000.0, -7.0, 0.7), f("PK", 3724.0, 1.6, 4.32), f("PK", 1311.0, -0.4, 1.52), f("PK", 7455.0, -1.0, 5.83), f("PK", 975.0, 0.5, 3.07)],
    jm1Curve: [-3.0, -2.93, -2.77, -2.55, -2.31, -2.03, -1.71, -1.36, -0.92, -0.42, -0.1, 0.13, 0.53, 0.92, 1.23, 1.51, 1.7, 1.75, 1.67, 1.43, 1.01, 0.43, -0.35, -1.33, -2.24, -3.02, -3.83, -4.47, -4.51, -3.81, -3.06, -3.33, -4.86, -6.71, -7.76, -8.2, -8.36, -7.11, -5.24, -5.88, -8.08, -8.22],
  },
  {
    id: "trn-conch-red",
    source: "Fahryst",
    rig: "IEC 711",
    note: "Bocal vermelho (Atmosphere)",
    target: "Harman in-ear",
    preamp: -1.8,
    filters: [f("LSC", 105.0, 0.7, 0.7), f("PK", 2429.0, 1.8, 0.96), f("PK", 158.0, -2.2, 0.75), f("PK", 715.0, 1.9, 0.98), f("PK", 1451.0, -0.9, 1.85), f("HSC", 10000.0, -7.7, 0.7), f("PK", 5597.0, 2.0, 2.85), f("PK", 7192.0, -1.3, 5.55), f("PK", 38.0, -0.2, 1.84), f("PK", 9619.0, -1.3, 3.31)],
    jm1Curve: [-4.04, -3.96, -3.78, -3.55, -3.28, -2.98, -2.64, -2.27, -1.82, -1.31, -0.87, -0.65, -0.28, 0.13, 0.49, 0.81, 1.04, 1.15, 1.15, 1.01, 0.73, 0.31, -0.27, -0.97, -1.46, -1.44, -1.25, -0.79, -0.29, -0.13, -0.54, -1.45, -2.53, -3.53, -4.61, -6.07, -7.38, -7.18, -5.99, -6.27, -7.61, -7.59],
  },
];

export function autoEqProfilesFor(model: AnyDeviceModel): AutoEqProfile[] {
  if (model === "liberty4_nc") return LIBERTY_4_NC;
  if (model === "life_q30" || model === "life_q30_cc") return LIFE_Q30;
  if (model === "trn_conch") return TRN_CONCH;
  return [];
}

// ---------------------------------------------------------------------------
// Biquad magnitude (RBJ cookbook) in dB
// ---------------------------------------------------------------------------
const FS = 48000;

function biquadDb(filter: ParametricFilter, freq: number): number {
  const A = Math.pow(10, filter.gain / 40);
  const w0 = (2 * Math.PI * filter.fc) / FS;
  const cosw = Math.cos(w0);
  const alpha = Math.sin(w0) / (2 * filter.q);
  let b0: number, b1: number, b2: number, a0: number, a1: number, a2: number;

  if (filter.type === "PK") {
    b0 = 1 + alpha * A;
    b1 = -2 * cosw;
    b2 = 1 - alpha * A;
    a0 = 1 + alpha / A;
    a1 = -2 * cosw;
    a2 = 1 - alpha / A;
  } else {
    const sq = 2 * Math.sqrt(A) * alpha;
    if (filter.type === "LSC") {
      b0 = A * (A + 1 - (A - 1) * cosw + sq);
      b1 = 2 * A * (A - 1 - (A + 1) * cosw);
      b2 = A * (A + 1 - (A - 1) * cosw - sq);
      a0 = A + 1 + (A - 1) * cosw + sq;
      a1 = -2 * (A - 1 + (A + 1) * cosw);
      a2 = A + 1 + (A - 1) * cosw - sq;
    } else {
      b0 = A * (A + 1 + (A - 1) * cosw + sq);
      b1 = -2 * A * (A - 1 + (A + 1) * cosw);
      b2 = A * (A + 1 + (A - 1) * cosw - sq);
      a0 = A + 1 - (A - 1) * cosw + sq;
      a1 = 2 * (A - 1 - (A + 1) * cosw);
      a2 = A + 1 - (A - 1) * cosw - sq;
    }
  }

  const w = (2 * Math.PI * freq) / FS;
  const c1 = Math.cos(w);
  const s1 = Math.sin(w);
  const c2 = Math.cos(2 * w);
  const s2 = Math.sin(2 * w);
  const nr = b0 + b1 * c1 + b2 * c2;
  const ni = -(b1 * s1 + b2 * s2);
  const dr = a0 + a1 * c1 + a2 * c2;
  const di = -(a1 * s1 + a2 * s2);
  const mag2 = (nr * nr + ni * ni) / (dr * dr + di * di);
  return 10 * Math.log10(mag2);
}

function interpLog(xs: number[], ys: number[], freq: number): number {
  if (freq <= xs[0]) return ys[0];
  const last = xs.length - 1;
  if (freq >= xs[last]) return ys[last];
  for (let i = 0; i < last; i++) {
    if (xs[i] <= freq && freq <= xs[i + 1]) {
      const t = (Math.log(freq) - Math.log(xs[i])) / (Math.log(xs[i + 1]) - Math.log(xs[i]));
      return ys[i] + t * (ys[i + 1] - ys[i]);
    }
  }
  return 0;
}

export function profileResponseDb(
  profile: AutoEqProfile,
  freq: number,
  target: AutoEqTarget = "jm1"
): number {
  if (target === "jm1") {
    return interpLog(JM1_GRID_HZ, profile.jm1Curve, freq);
  }
  return profile.filters.reduce((acc, flt) => acc + biquadDb(flt, freq), 0);
}

// ---------------------------------------------------------------------------
// Fit onto the 8 hardware bands
// ---------------------------------------------------------------------------
export const DEVICE_BAND_HZ = [100, 200, 400, 800, 1600, 3200, 6400, 12800];
const DEVICE_Q = 1.1;
const BASIS_GAIN = 6;

// 1/12-octave grid from 50 Hz to 16 kHz
const GRID: number[] = (() => {
  const out: number[] = [];
  for (let o = Math.log2(50); o <= Math.log2(16000) + 1e-9; o += 1 / 12) {
    out.push(Math.pow(2, o));
  }
  return out;
})();

// Ears are least sensitive / measurements least reliable at the extremes.
const WEIGHTS = GRID.map((hz) => {
  if (hz < 80) return 0.35;
  if (hz > 11000) return 0.45;
  if (hz >= 2500 && hz <= 9000) return 1.1;
  return 1;
});

const BASIS: number[][] = GRID.map((hz) =>
  DEVICE_BAND_HZ.map(
    (fc) => biquadDb({ type: "PK", fc, gain: BASIS_GAIN, q: DEVICE_Q }, hz) / BASIS_GAIN
  )
);

/**
 * Weighted, ridge-regularised least squares of the 8 hardware gains under the
 * ±6 dB box constraint, solved by exact coordinate descent (stable, converges
 * in a few dozen sweeps). Overall level is irrelevant, so the target is
 * mean-removed first and the result re-centred inside the hardware range.
 */
export function fitProfileToBands(
  profile: AutoEqProfile,
  intensity = 1,
  target: AutoEqTarget = "jm1"
): number[] {
  const raw = GRID.map((hz) => profileResponseDb(profile, hz, target) * intensity);
  const wSum = WEIGHTS.reduce((a, w) => a + w, 0);
  const mean = raw.reduce((a, v, k) => a + v * WEIGHTS[k], 0) / wSum;
  const desired = raw.map((v) => v - mean);

  const nB = DEVICE_BAND_HZ.length;
  const lambda = 0.6;
  const clamp = (v: number) => Math.max(-6, Math.min(6, v));
  const g = new Array(nB).fill(0);
  const pred = new Array(GRID.length).fill(0);
  const colNorm = DEVICE_BAND_HZ.map((_, j) =>
    GRID.reduce((a, _hz, k) => a + WEIGHTS[k] * BASIS[k][j] * BASIS[k][j], 0)
  );

  for (let sweep = 0; sweep < 80; sweep++) {
    let delta = 0;
    for (let j = 0; j < nB; j++) {
      let num = 0;
      for (let k = 0; k < GRID.length; k++) {
        const resid = desired[k] - pred[k] + BASIS[k][j] * g[j];
        num += WEIGHTS[k] * BASIS[k][j] * resid;
      }
      const next = clamp(num / (colNorm[j] + lambda));
      const d = next - g[j];
      if (d !== 0) {
        for (let k = 0; k < GRID.length; k++) pred[k] += BASIS[k][j] * d;
        g[j] = next;
        delta = Math.max(delta, Math.abs(d));
      }
    }
    if (delta < 1e-4) break;
  }

  // Re-centre: use the full ±6 dB window symmetrically.
  const hi = Math.max(...g);
  const lo = Math.min(...g);
  const shift = (hi + lo) / 2;
  return g.map((v) => Math.round(clamp(v - shift) * 10) / 10);
}

/** Continuous curve (dB) of the AutoEQ target sampled at band-index space. */
export function profileCurveSamples(
  profile: AutoEqProfile,
  intensity: number,
  target: AutoEqTarget = "jm1",
  steps = 72
): { idx: number; db: number }[] {
  const raw: { idx: number; db: number }[] = [];
  for (let s = 0; s <= steps; s++) {
    const idx = (7 * s) / steps;
    const hz = 100 * Math.pow(2, idx);
    raw.push({ idx, db: profileResponseDb(profile, hz, target) * intensity });
  }
  // remove level so it sits on the same zero line as the hardware curve
  const mean = raw.reduce((a, p) => a + p.db, 0) / raw.length;
  return raw.map((p) => ({ idx: p.idx, db: p.db - mean }));
}


export const WIRED_BAND_HZ = [62, 125, 250, 500, 1000, 2000, 4000, 8000, 12500, 16000];

/**
 * Fits any AutoEQ profile onto 10 octave-spaced PipeWire peaking bands (±12 dB)
 * or uses the raw 10-band parametric filters for Harman, returning both the
 * PipeWire filter chain and a safe negative preamp.
 */
export function buildWiredAutoEq(
  profile: AutoEqProfile,
  intensity = 1,
  target: AutoEqTarget = "jm1"
): { preamp: number; filters: WiredFilter[]; bandsDb: number[] } {
  if (target === "harman") {
    const filters: WiredFilter[] = profile.filters.map((flt) => ({
      filter_type: flt.type,
      fc: flt.fc,
      gain: Math.round(flt.gain * intensity * 100) / 100,
      q: flt.q,
    }));
    // Also compute 10-band visual representation for the chart
    const bandsDb = WIRED_BAND_HZ.map((hz) => {
      const v = profileResponseDb(profile, hz, "harman") * intensity;
      return Math.max(-12, Math.min(12, Math.round(v * 10) / 10));
    });
    return {
      preamp: Math.round(profile.preamp * intensity * 10) / 10,
      filters,
      bandsDb,
    };
  }

  // Fit 10 peaking filters (Q=1.41, ±12 dB) onto the JM-1 curve
  const raw = GRID.map((hz) => profileResponseDb(profile, hz, "jm1") * intensity);
  const wSum = WEIGHTS.reduce((a, w) => a + w, 0);
  const mean = raw.reduce((a, v, k) => a + v * WEIGHTS[k], 0) / wSum;
  const desired = raw.map((v) => v - mean);

  const nB = WIRED_BAND_HZ.length;
  const basis = GRID.map((hz) =>
    WIRED_BAND_HZ.map(
      (fc) => biquadDb({ type: "PK", fc, gain: BASIS_GAIN, q: 1.41 }, hz) / BASIS_GAIN
    )
  );
  const colNorm = WIRED_BAND_HZ.map((_, j) =>
    GRID.reduce((a, _hz, k) => a + WEIGHTS[k] * basis[k][j] * basis[k][j], 0)
  );
  const clamp = (v: number) => Math.max(-12, Math.min(12, v));
  const g = new Array(nB).fill(0);
  const pred = new Array(GRID.length).fill(0);

  for (let sweep = 0; sweep < 80; sweep++) {
    for (let j = 0; j < nB; j++) {
      let num = 0;
      for (let k = 0; k < GRID.length; k++) {
        num += WEIGHTS[k] * basis[k][j] * (desired[k] - pred[k] + basis[k][j] * g[j]);
      }
      const next = clamp(num / (colNorm[j] + 0.5));
      const d = next - g[j];
      if (d !== 0) {
        for (let k = 0; k < GRID.length; k++) pred[k] += basis[k][j] * d;
        g[j] = next;
      }
    }
  }

  const bandsDb = g.map((v) => Math.round(clamp(v) * 10) / 10);
  const peakBoost = Math.max(0, ...bandsDb);
  const preamp = Math.round(-Math.min(12, peakBoost + 0.5) * 10) / 10;
  const filters: WiredFilter[] = WIRED_BAND_HZ.map((fc, i) => ({
    filter_type: "PK",
    fc,
    gain: bandsDb[i],
    q: 1.41,
  }));
  return { preamp, filters, bandsDb };
}

/** Parses standard AutoEQ / Squig.link / Equalizer APO ParametricEQ .txt files. */
export function parseParametricEqTxt(text: string): {
  preamp: number;
  filters: WiredFilter[];
  bandsDb: number[];
} {
  let preamp = 0;
  const filters: WiredFilter[] = [];

  for (const line of text.split(/\r?\n/)) {
    const pm = line.match(/Preamp:\s*([+-]?[\d.]+)\s*dB/i);
    if (pm) {
      preamp = Number(pm[1]);
      continue;
    }
    const fm = line.match(
      /Filter\s+\d+:\s+ON\s+(PK|LSC|HSC)\s+Fc\s+([\d.]+)\s+Hz\s+Gain\s+([+-]?[\d.]+)\s+dB\s+Q\s+([\d.]+)/i
    );
    if (fm) {
      filters.push({
        filter_type: fm[1].toUpperCase() as "PK" | "LSC" | "HSC",
        fc: Number(fm[2]),
        gain: Number(fm[3]),
        q: Number(fm[4]),
      });
    }
  }

  if (filters.length === 0) {
    throw new Error("Nenhum filtro válido encontrado no arquivo .txt.");
  }

  const pseudo: AutoEqProfile = {
    id: "imported",
    source: "Importado",
    rig: "PEQ",
    target: "Custom",
    preamp,
    filters: filters.map((fl) => ({
      type: fl.filter_type,
      fc: fl.fc,
      gain: fl.gain,
      q: fl.q,
    })),
    jm1Curve: [],
  };
  const bandsDb = WIRED_BAND_HZ.map((hz) => {
    const v = profileResponseDb(pseudo, hz, "harman");
    return Math.max(-12, Math.min(12, Math.round(v * 10) / 10));
  });
  if (preamp === 0) {
    const peak = Math.max(0, ...bandsDb);
    preamp = -Math.round((peak + 0.5) * 10) / 10;
  }
  return { preamp, filters, bandsDb };
}
