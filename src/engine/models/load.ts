import type { ISODate, RunLog, SessionLog } from '../types';
import { addDays, diffDays } from '../dates';

/**
 * Training load (Foster 2001 session-RPE): load = RPE × minutes. Runs and lifts share the unit.
 * Acute = 7-day EWMA, chronic = 28-day EWMA. Ratio > 1.3 caution, > 1.5 forces an easier plan.
 * The ratio is one input only; its injury-prediction value is disputed.
 */

export function dailyLoads(sessions: SessionLog[], runs: RunLog[], from: ISODate, to: ISODate): number[] {
  const n = diffDays(to, from) + 1;
  const arr = new Array(Math.max(0, n)).fill(0);
  for (const s of sessions) {
    const i = diffDays(s.date, from);
    if (i < 0 || i >= n) continue;
    arr[i] += (s.sessionRpe ?? 6) * (s.durationMin ?? 55);
  }
  for (const r of runs) {
    const i = diffDays(r.date, from);
    if (i < 0 || i >= n) continue;
    arr[i] += (r.rpe ?? (r.runType === 'easy' ? 4 : r.runType === 'tempo' ? 7 : 6)) * r.durationMin;
  }
  return arr;
}

export function ewma(values: number[], days: number): number {
  const lambda = 2 / (days + 1);
  let v = 0;
  for (const x of values) v = lambda * x + (1 - lambda) * v;
  return v;
}

export interface LoadState {
  acute: number;
  chronic: number;
  ratio: number | null;
}

export function loadState(sessions: SessionLog[], runs: RunLog[], today: ISODate): LoadState {
  const from = addDays(today, -55);
  const loads = dailyLoads(sessions, runs, from, today);
  const acute = ewma(loads, 7);
  const chronic = ewma(loads, 28);
  // Ratio is meaningless until ~3 weeks of history exist.
  const firstActivity = [...sessions.map((s) => s.date), ...runs.map((r) => r.date)].sort()[0];
  const enoughHistory = firstActivity != null && diffDays(today, firstActivity) >= 21;
  return { acute, chronic, ratio: enoughHistory && chronic > 0 ? acute / chronic : null };
}
