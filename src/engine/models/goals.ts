import type { DailyCheckIn, EngineInput, ISODate, Measurement, RunLog, SessionLog } from '../types';
import { addDays, diffDays } from '../dates';
import { getExercise, EXERCISES } from '../knowledge/exercises';
import { workingSets } from './strength';
import { weightTrend } from './energy';

/**
 * Bi-weekly goals (design doc Rev 2, item 11). Every 14 days the engine proposes
 * one performance, one habit and one body goal, each sized to be ~70% likely.
 */

export type GoalMetric =
  | { type: 'liftLoad'; exerciseId: string; loadKg: number; reps: number }
  | { type: 'longRun'; km: number }
  | { type: 'weighIns'; days: number }
  | { type: 'proteinDays'; days: number; minG: number }
  | { type: 'gymSessions'; sessions: number }
  | { type: 'waistDrop'; cm: number; baselineCm: number }
  | { type: 'weightTrend'; targetKg: number }
  | { type: 'custom' };

export interface Goal {
  id: string;
  kind: 'performance' | 'habit' | 'body' | 'personal';
  title: string;
  metric: GoalMetric;
}

export interface GoalProgress {
  value: number;
  target: number;
  progress: number;
  hit: boolean;
  paused: boolean;
  label: string;
}

export const CYCLE_DAYS = 14;

export function cycleOf(programStart: ISODate, today: ISODate): { index: number; start: ISODate; end: ISODate } {
  const index = Math.max(0, Math.floor(diffDays(today, programStart) / CYCLE_DAYS));
  const start = addDays(programStart, index * CYCLE_DAYS);
  return { index, start, end: addDays(start, CYCLE_DAYS - 1) };
}

const MAIN_LIFTS = ['bb_bench', 'bb_squat', 'bb_rdl', 'assisted_pullup', 'lat_pulldown', 'incline_db_press'];

function inRange<T extends { date: ISODate }>(xs: T[], from: ISODate, to: ISODate): T[] {
  return xs.filter((x) => x.date >= from && x.date <= to);
}

function lastLoad(sessions: SessionLog[], exerciseId: string): { load: number; reps: number } | null {
  const sorted = [...sessions].sort((a, b) => b.date.localeCompare(a.date));
  for (const s of sorted) {
    const sets = workingSets(s, exerciseId);
    if (sets.length) {
      const assisted = getExercise(exerciseId).loadType === 'assisted';
      const load = assisted ? Math.min(...sets.map((x) => x.weightKg)) : Math.max(...sets.map((x) => x.weightKg));
      return { load, reps: Math.max(...sets.filter((x) => x.weightKg === load).map((x) => x.reps)) };
    }
  }
  return null;
}

function rate(n: number, of: number): number {
  return of > 0 ? n / of : 0;
}

export function proposeGoals(input: EngineInput, cycleStart: ISODate): Goal[] {
  const goals: Goal[] = [];
  const prevFrom = addDays(cycleStart, -CYCLE_DAYS);
  const prevTo = addDays(cycleStart, -1);

  // Performance: main lift with history, two increments up (1 for barbell lower body), else long run.
  const candidates = MAIN_LIFTS.map((id) => ({ id, last: lastLoad(input.sessions, id) })).filter((c) => c.last);
  if (candidates.length) {
    const c = candidates[0];
    const ex = getExercise(c.id);
    const assisted = ex.loadType === 'assisted';
    const step = ex.region === 'lower' && ex.loadType === 'barbell' ? 5 : ex.increment || 2.5;
    const target = assisted ? Math.max(0, c.last!.load - step) : c.last!.load + step;
    const reps = 8;
    goals.push({
      id: `perf-${c.id}`,
      kind: 'performance',
      title: assisted ? `${ex.name}: ${reps} reps at ${target} kg assist` : `${ex.name}: ${target} kg × ${reps}`,
      metric: { type: 'liftLoad', exerciseId: c.id, loadKg: target, reps },
    });
  } else {
    const longs = input.runs.filter((r) => r.runType === 'long').sort((a, b) => b.date.localeCompare(a.date));
    const km = Math.round(((longs[0]?.distanceKm ?? 3) + 0.5) * 2) / 2;
    goals.push({ id: 'perf-longrun', kind: 'performance', title: `Long run ${km} km without stopping`, metric: { type: 'longRun', km } });
  }

  // Habit: weakest area from the previous 14 days.
  const prevCheck = inRange(input.checkIns, prevFrom, prevTo);
  const weighRate = rate(prevCheck.filter((c) => c.weightKg != null).length, CYCLE_DAYS);
  const proteinRate = rate(prevCheck.filter((c) => (c.proteinG ?? 0) >= input.profile.proteinTargetG - 10).length, CYCLE_DAYS);
  const gymRate = rate(inRange(input.sessions, prevFrom, prevTo).length, 6);
  const habits = [
    { r: weighRate, g: (d: number) => ({ id: 'habit-weigh', kind: 'habit' as const, title: `Weigh in ${d} of 14 mornings`, metric: { type: 'weighIns' as const, days: d } }) },
    { r: proteinRate, g: (d: number) => ({ id: 'habit-protein', kind: 'habit' as const, title: `Hit protein on ${d} of 14 days`, metric: { type: 'proteinDays' as const, days: d, minG: input.profile.proteinTargetG - 10 } }) },
    { r: gymRate, g: (d: number) => ({ id: 'habit-gym', kind: 'habit' as const, title: `${Math.min(6, Math.max(4, Math.round(d / 2.33)))} of 6 gym sessions`, metric: { type: 'gymSessions' as const, sessions: Math.min(6, Math.max(4, Math.round(d / 2.33))) } }) },
  ].sort((a, b) => a.r - b.r);
  const weakest = habits[0];
  // ~70% likely: a little above recent rate, never below 8 of 14.
  const days = Math.min(14, Math.max(8, Math.round(weakest.r * 14) + 2));
  goals.push(weakest.g(days));

  // Body: waist if measured, else weight trend.
  const waists = input.measurements.filter((m) => m.waistCm != null).sort((a, b) => b.date.localeCompare(a.date));
  if (waists.length) {
    goals.push({ id: 'body-waist', kind: 'body', title: 'Waist down 1 cm', metric: { type: 'waistDrop', cm: 1, baselineCm: waists[0].waistCm! } });
  } else {
    const t = weightTrend(input.checkIns, input.profile.programStart, cycleStart, input.profile.startWeightKg);
    const now = t[t.length - 1]?.trend ?? input.profile.startWeightKg;
    const target = Math.round((now - now * input.profile.lossRatePerWeek * 2) * 10) / 10;
    goals.push({ id: 'body-weight', kind: 'body', title: `Weight trend at or below ${target} kg`, metric: { type: 'weightTrend', targetKg: target } });
  }
  return goals;
}

export function evaluateGoal(goal: Goal, input: EngineInput, cycleStart: ISODate, cycleEnd: ISODate, manualDone = false): GoalProgress {
  const to = input.today < cycleEnd ? input.today : cycleEnd;
  const checks: DailyCheckIn[] = inRange(input.checkIns, cycleStart, to);
  const sessions = inRange(input.sessions, cycleStart, to);
  const runs: RunLog[] = inRange(input.runs, cycleStart, to);
  const paused =
    checks.some((c) => (c.tags ?? []).includes('sickBelowNeck') || c.medicalRedFlag) ||
    (goal.kind === 'performance' && sessions.some((s) => s.sets.some((x) => x.painFlag)));
  const m = goal.metric;
  const mk = (value: number, target: number, label: string, lowerIsBetter = false): GoalProgress => {
    const hit = lowerIsBetter ? value <= target : value >= target;
    const progress = lowerIsBetter ? (hit ? 1 : Math.max(0, Math.min(1, target / Math.max(value, 0.01)))) : Math.max(0, Math.min(1, target ? value / target : 0));
    return { value, target, progress, hit, paused: paused && !hit, label };
  };
  switch (m.type) {
    case 'liftLoad': {
      const ex = EXERCISES[m.exerciseId];
      const assisted = ex?.loadType === 'assisted';
      let best: number | null = null;
      for (const s of sessions)
        for (const set of workingSets(s, m.exerciseId))
          if (set.reps >= m.reps) best = best == null ? set.weightKg : assisted ? Math.min(best, set.weightKg) : Math.max(best, set.weightKg);
      if (assisted) return mk(best ?? m.loadKg + 10, m.loadKg, best != null ? `${best} kg assist` : 'not yet', true);
      return mk(best ?? 0, m.loadKg, best != null ? `${best} kg × ${m.reps}` : 'not yet');
    }
    case 'longRun': {
      const best = Math.max(0, ...runs.filter((r) => !r.walkBreaks).map((r) => r.distanceKm));
      return mk(best, m.km, `${best} km`);
    }
    case 'weighIns': {
      const n = checks.filter((c) => c.weightKg != null).length;
      return mk(n, m.days, `${n} of ${m.days}`);
    }
    case 'proteinDays': {
      const n = checks.filter((c) => (c.proteinG ?? 0) >= m.minG).length;
      return mk(n, m.days, `${n} of ${m.days}`);
    }
    case 'gymSessions':
      return mk(sessions.length, m.sessions, `${sessions.length} of ${m.sessions}`);
    case 'waistDrop': {
      const ws: Measurement[] = inRange(input.measurements, cycleStart, to).filter((x) => x.waistCm != null);
      const latest = ws.sort((a, b) => b.date.localeCompare(a.date))[0]?.waistCm ?? m.baselineCm;
      const drop = Math.round((m.baselineCm - latest) * 10) / 10;
      return mk(drop, m.cm, `${drop} cm down`);
    }
    case 'weightTrend': {
      const t = weightTrend(input.checkIns, input.profile.programStart, to, input.profile.startWeightKg);
      const now = Math.round((t[t.length - 1]?.trend ?? input.profile.startWeightKg) * 10) / 10;
      return mk(now, m.targetKg, `${now} kg`, true);
    }
    case 'custom':
      return { value: manualDone ? 1 : 0, target: 1, progress: manualDone ? 1 : 0, hit: manualDone, paused: false, label: manualDone ? 'done' : 'open' };
  }
}

/** Make a goal easier (-1) or harder (+1) by one step, keeping the title in sync. */
export function adjustGoal(goal: Goal, dir: 1 | -1): Goal {
  const m = goal.metric;
  switch (m.type) {
    case 'liftLoad': {
      const ex = EXERCISES[m.exerciseId];
      const assisted = ex?.loadType === 'assisted';
      const step = ex?.increment || 2.5;
      const loadKg = Math.max(0, m.loadKg + (assisted ? -dir : dir) * step);
      const name = ex?.name ?? m.exerciseId;
      return { ...goal, metric: { ...m, loadKg }, title: assisted ? `${name}: ${m.reps} reps at ${loadKg} kg assist` : `${name}: ${loadKg} kg × ${m.reps}` };
    }
    case 'longRun': {
      const km = Math.max(1, m.km + dir * 0.5);
      return { ...goal, metric: { ...m, km }, title: `Long run ${km} km without stopping` };
    }
    case 'weighIns': {
      const days = Math.min(14, Math.max(1, m.days + dir));
      return { ...goal, metric: { ...m, days }, title: `Weigh in ${days} of 14 mornings` };
    }
    case 'proteinDays': {
      const days = Math.min(14, Math.max(1, m.days + dir));
      return { ...goal, metric: { ...m, days }, title: `Hit protein on ${days} of 14 days` };
    }
    case 'gymSessions': {
      const sessions = Math.min(6, Math.max(1, m.sessions + dir));
      return { ...goal, metric: { ...m, sessions }, title: `${sessions} of 6 gym sessions` };
    }
    case 'waistDrop': {
      const cm = Math.max(0.5, m.cm + dir * 0.5);
      return { ...goal, metric: { ...m, cm }, title: `Waist down ${cm} cm` };
    }
    case 'weightTrend': {
      const targetKg = Math.round((m.targetKg - dir * 0.2) * 10) / 10;
      return { ...goal, metric: { ...m, targetKg }, title: `Weight trend at or below ${targetKg} kg` };
    }
    case 'custom':
      return goal;
  }
}

export function personalGoal(title: string): Goal {
  return { id: `personal-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30)}`, kind: 'personal', title, metric: { type: 'custom' } };
}
