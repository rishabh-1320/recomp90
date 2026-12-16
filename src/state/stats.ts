import { e1rm, effectiveLoad, getExercise, bodyWeightOn, diffDays, addDays, type EngineInput, type ISODate, type RunLog, type RunType, type SessionLog, type SetLog } from '@/engine';

export const RUN_NAME: Record<RunType, string> = { easy: 'Easy run', tempo: 'Tempo run', long: 'Long run' };

/** Best working set of an exercise in a session (by e1RM). */
export function bestSet(sets: SetLog[], input: EngineInput, date: ISODate): { set: SetLog; e1: number } | null {
  let best: { set: SetLog; e1: number } | null = null;
  for (const s of sets) {
    if (s.warmup || s.reps <= 0) continue;
    const ex = getExercise(s.exerciseId);
    const v = e1rm(effectiveLoad(ex, s.weightKg, bodyWeightOn(input, date)), s.reps, s.rir ?? 2);
    if (!best || v > best.e1) best = { set: s, e1: v };
  }
  return best;
}

export interface ExerciseDone {
  exerciseId: string;
  sets: SetLog[];
  topWeight: number;
  bestReps: number;
}

/** Group a session's sets by exercise in logged order. */
export function byExercise(s: SessionLog): ExerciseDone[] {
  const out: ExerciseDone[] = [];
  for (const x of s.sets) {
    if (x.warmup) continue;
    let e = out.find((o) => o.exerciseId === x.exerciseId);
    if (!e) {
      e = { exerciseId: x.exerciseId, sets: [], topWeight: 0, bestReps: 0 };
      out.push(e);
    }
    e.sets.push(x);
    e.topWeight = Math.max(e.topWeight, x.weightKg);
    if (x.weightKg === e.topWeight) e.bestReps = Math.max(e.bestReps, x.reps);
  }
  return out;
}

export function sessionTonnes(s: SessionLog): number {
  return s.sets.filter((x) => !x.warmup).reduce((a, x) => a + x.weightKg * x.reps * (getExercise(x.exerciseId).perHand ? 2 : 1), 0) / 1000;
}

export interface NewBest {
  exerciseId: string;
  weightKg: number;
  reps: number;
  prevWeight: number | null;
}

/** Exercises where this session beat every earlier session's best e1RM. */
export function newBests(input: EngineInput, s: SessionLog): NewBest[] {
  const out: NewBest[] = [];
  for (const e of byExercise(s)) {
    const mine = bestSet(e.sets, input, s.date);
    if (!mine) continue;
    let prev: { set: SetLog; e1: number } | null = null;
    for (const o of input.sessions) {
      if (o.id === s.id || o.date > s.date || (o.date === s.date && o.id > s.id)) continue;
      const b = bestSet(
        o.sets.filter((x) => x.exerciseId === e.exerciseId),
        input,
        o.date,
      );
      if (b && (!prev || b.e1 > prev.e1)) prev = b;
    }
    if (prev && mine.e1 > prev.e1 + 0.01) out.push({ exerciseId: e.exerciseId, weightKg: mine.set.weightKg, reps: mine.set.reps, prevWeight: prev.set.weightKg });
  }
  return out;
}

/** 7-day average weight series (one point per weigh-in day). */
export function weightSeries(input: EngineInput): { date: ISODate; avg: number; raw: number }[] {
  const ws = input.checkIns.filter((c) => c.weightKg != null).sort((a, b) => a.date.localeCompare(b.date));
  return ws.map((c) => {
    const win = ws.filter((x) => x.date <= c.date && diffDays(c.date, x.date) < 7);
    return { date: c.date, avg: win.reduce((a, x) => a + x.weightKg!, 0) / win.length, raw: c.weightKg! };
  });
}

export function currentWeight(input: EngineInput): number {
  const s = weightSeries(input);
  return s.length ? s[s.length - 1].avg : input.profile.startWeightKg;
}

/** Change per week of the 7-day average over the last 14 days (kg, negative = loss). */
export function weeklyRate(input: EngineInput): number | null {
  const s = weightSeries(input);
  if (s.length < 2) return null;
  const last = s[s.length - 1];
  const from = s.find((p) => diffDays(last.date, p.date) <= 14) ?? s[0];
  const days = diffDays(last.date, from.date);
  if (days < 5) return null;
  return ((last.avg - from.avg) / days) * 7;
}

export function runPace(r: RunLog): number {
  return r.distanceKm > 0 ? r.durationMin / r.distanceKm : 0;
}

/** Average easy pace (min/km) over runs in a window of days ending at `end`. */
export function easyPace(runs: RunLog[], from: ISODate, to: ISODate): number | null {
  const xs = runs.filter((r) => r.runType === 'easy' && r.date >= from && r.date <= to && r.distanceKm > 0);
  if (!xs.length) return null;
  return xs.reduce((a, r) => a + runPace(r), 0) / xs.length;
}

/** Weekly long-run distance for the last n program weeks. */
export function longRunsByWeek(input: EngineInput, n: number): { label: string; km: number }[] {
  const start = input.profile.programStart;
  const nowWeek = Math.max(0, Math.floor(diffDays(input.today, start) / 7));
  const out: { label: string; km: number }[] = [];
  for (let w = Math.max(0, nowWeek - n + 1); w <= nowWeek; w++) {
    const a = addDays(start, w * 7);
    const b = addDays(a, 6);
    const km = Math.max(0, ...input.runs.filter((r) => r.date >= a && r.date <= b && r.runType === 'long').map((r) => r.distanceKm));
    out.push({ label: `W${w + 1}`, km });
  }
  return out;
}

export function dayNumber(input: EngineInput, d: ISODate = input.today): number {
  return diffDays(d, input.profile.programStart) + 1;
}
