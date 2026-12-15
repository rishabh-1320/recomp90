import type { Exercise, SessionLog, SetLog, ISODate } from '../types';

/**
 * Strength (e1RM) model. Epley with reps-in-reserve:
 * e1RM = load × (1 + (reps + RIR) / 30). Assumed accurate within ~5% for 3-12 reps.
 */

export function effectiveLoad(ex: Exercise, weightKg: number, bodyWeightKg: number): number {
  if (ex.loadType === 'assisted') return Math.max(0, bodyWeightKg - weightKg);
  if (ex.loadType === 'bodyweight') return bodyWeightKg + weightKg;
  return weightKg;
}

export function e1rm(load: number, reps: number, rir: number): number {
  if (reps <= 0 || load <= 0) return 0;
  return load * (1 + (reps + Math.max(0, rir)) / 30);
}

/** Load that gives `reps` at `rir` for a given e1RM. Inverse of e1rm(). */
export function loadFor(e1: number, reps: number, rir: number): number {
  return e1 / (1 + (reps + rir) / 30);
}

export function correctedRir(set: SetLog, targetRir: number, rirBias: number): number {
  const raw = set.rir ?? targetRir;
  return Math.max(0, raw + rirBias);
}

export function workingSets(session: SessionLog, exerciseId: string): SetLog[] {
  return session.sets.filter((s) => s.exerciseId === exerciseId && !s.warmup && s.reps > 0);
}

export interface LiftPoint {
  date: ISODate;
  e1rm: number;
}

/** Session e1RM = best set of that exercise in each session. */
export function liftHistory(
  ex: Exercise,
  sessions: SessionLog[],
  bodyWeightAt: (d: ISODate) => number,
  rirBias: number,
  defaultRir = 2,
): LiftPoint[] {
  const out: LiftPoint[] = [];
  const sorted = [...sessions].sort((a, b) => a.date.localeCompare(b.date));
  for (const s of sorted) {
    const sets = workingSets(s, ex.id);
    if (!sets.length) continue;
    const bw = bodyWeightAt(s.date);
    let best = 0;
    for (const set of sets) {
      const v = e1rm(effectiveLoad(ex, set.weightKg, bw), set.reps, correctedRir(set, defaultRir, rirBias));
      if (v > best) best = v;
    }
    if (best > 0) out.push({ date: s.date, e1rm: best });
  }
  return out;
}

export type LiftStatus = 'new' | 'progressing' | 'stalled' | 'regressing' | 'steady';

/** Trend = 3-session moving average. Status per design doc thresholds. */
export function liftStatus(points: LiftPoint[]): { status: LiftStatus; trend: number | null } {
  if (points.length === 0) return { status: 'new', trend: null };
  const ma = (end: number) => {
    const slice = points.slice(Math.max(0, end - 3), end);
    return slice.reduce((a, p) => a + p.e1rm, 0) / slice.length;
  };
  const trend = ma(points.length);
  if (points.length < 4) return { status: 'steady', trend };
  const prev = ma(points.length - 3);
  const change = (trend - prev) / prev;
  if (change >= 0.01) return { status: 'progressing', trend };
  if (change <= -0.03) return { status: 'regressing', trend };
  // "flat 3 sessions": last 3 session e1RMs within 1% of each other.
  const last3 = points.slice(-3).map((p) => p.e1rm);
  const spread = (Math.max(...last3) - Math.min(...last3)) / Math.max(...last3);
  return { status: spread < 0.01 ? 'stalled' : 'steady', trend };
}
