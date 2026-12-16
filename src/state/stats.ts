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

/** First and latest values of a measurement field. */
export function measureSpan(input: EngineInput, key: 'waistCm' | 'chestCm' | 'armCm' | 'thighCm' | 'hipsCm' | 'bodyFatPct' | 'muscleKg'): { first: number; last: number; prev: number | null; date: ISODate; firstDate: ISODate } | null {
  const xs = input.measurements.filter((m) => m[key] != null).sort((a, b) => a.date.localeCompare(b.date));
  if (!xs.length) return null;
  return { first: xs[0][key]!, last: xs[xs.length - 1][key]!, prev: xs.length > 1 ? xs[xs.length - 2][key]! : null, date: xs[xs.length - 1].date, firstDate: xs[0].date };
}

/** Lightest assistance used for 5+ rep assisted pull-up sets, per session, oldest first. */
export function assistSeries(input: EngineInput): { date: ISODate; kg: number; sets8: number; sets: number }[] {
  return input.sessions
    .map((s) => {
      const sets = s.sets.filter((x) => x.exerciseId === 'assisted_pullup' && !x.warmup && x.reps > 0);
      if (!sets.length) return null;
      const good = sets.filter((x) => x.reps >= 5);
      const kg = good.length ? Math.min(...good.map((x) => x.weightKg)) : Math.min(...sets.map((x) => x.weightKg));
      return { date: s.date, kg, sets8: sets.filter((x) => x.weightKg === kg && x.reps >= 8).length, sets: sets.filter((x) => x.weightKg === kg).length };
    })
    .filter((p): p is { date: ISODate; kg: number; sets8: number; sets: number } => !!p)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Easy-run pace per run (min/km), oldest first. */
export function easyPaceSeries(input: EngineInput): { date: ISODate; pace: number }[] {
  return input.runs
    .filter((r) => r.runType === 'easy' && r.distanceKm > 0)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((r) => ({ date: r.date, pace: runPace(r) }));
}

/** Four evenly spaced date labels for a series. */
export function dateTicks(dates: ISODate[], n = 4, fmt: (d: ISODate) => string): string[] {
  if (!dates.length) return [];
  if (dates.length <= n) return dates.map(fmt);
  return Array.from({ length: n }, (_, i) => fmt(dates[Math.round((i * (dates.length - 1)) / (n - 1))]));
}

/** Per-session summary of one exercise: "4 sets of 8 reps at 42.5 kg". */
export function topSets(input: EngineInput, exerciseId: string): { date: ISODate; sessionId: string; sets: number; repsMin: number; repsMax: number; kg: number; e1: number }[] {
  const out: { date: ISODate; sessionId: string; sets: number; repsMin: number; repsMax: number; kg: number; e1: number }[] = [];
  for (const s of input.sessions) {
    const xs = s.sets.filter((x) => x.exerciseId === exerciseId && !x.warmup && x.reps > 0);
    if (!xs.length) continue;
    const b = bestSet(xs, input, s.date);
    if (!b) continue;
    const kg = b.set.weightKg;
    const atKg = xs.filter((x) => x.weightKg === kg);
    out.push({ date: s.date, sessionId: s.id, sets: atKg.length, repsMin: Math.min(...atKg.map((x) => x.reps)), repsMax: Math.max(...atKg.map((x) => x.reps)), kg, e1: b.e1 });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}
