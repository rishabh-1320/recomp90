import type { ISODate, PlannedRun, RunLog, RunType } from '../types';
import { addDays, diffDays, weekStart } from '../dates';

/**
 * Running plan (design doc: running fitness model + run rules; PRD 4.4, 7.3).
 * - Weekly distance +10% max over last completed week; hard cap 30% over 2 weeks.
 * - Missed long run: repeat the last long-run distance.
 * - Run pain ≥ 3 or shin pain on 2 runs in a row: volume −50%, easy only.
 * - Run-walk allowed in program weeks 1-4 or when legs are heavy.
 */

export const SPLIT: Record<RunType, number> = { easy: 0.3, tempo: 0.25, long: 0.45 };

function weekKm(runs: RunLog[], monday: ISODate): number {
  const end = addDays(monday, 6);
  return runs.filter((r) => r.date >= monday && r.date <= end).reduce((a, r) => a + r.distanceKm, 0);
}

export function runPainFlag(runs: RunLog[], today: ISODate): boolean {
  const recent = [...runs].filter((r) => r.date < today && diffDays(today, r.date) <= 14).sort((a, b) => b.date.localeCompare(a.date));
  if (recent.some((r) => Object.values(r.pain ?? {}).some((v) => (v ?? 0) >= 3))) {
    // Cleared after 2 pain-free runs since the last painful one.
    const idx = recent.findIndex((r) => Object.values(r.pain ?? {}).some((v) => (v ?? 0) >= 3));
    return idx < 2;
  }
  const shin = recent.slice(0, 2).filter((r) => (r.pain?.shin ?? 0) > 0);
  return shin.length === 2;
}

export function planWeekRuns(args: {
  runs: RunLog[];
  weekMonday: ISODate;
  programWeek: number;
  deload: boolean;
  days: { date: ISODate; runType: RunType }[];
}): PlannedRun[] {
  const { runs, weekMonday, programWeek, deload, days } = args;
  const prevMonday = addDays(weekMonday, -7);
  const prevKm = weekKm(runs, prevMonday);
  const prev2Km = weekKm(runs, addDays(weekMonday, -14));
  const pain = runPainFlag(runs, weekMonday);
  const runWalk = programWeek <= 4;

  // Week 1 or no run history: assessment runs (design doc Week 1).
  const history = runs.filter((r) => r.date < weekMonday);
  if (history.length === 0) {
    return days.map(({ date, runType }) => ({
      date,
      runType,
      runWalk: true,
      distanceKm: runType === 'easy' ? 2 : runType === 'tempo' ? 1.6 : 3,
      note:
        runType === 'easy'
          ? 'Assessment: 20 min easy run-walk at a pace where you can talk.'
          : runType === 'tempo'
            ? 'Assessment: warm up, then 1.6 km at a steady hard effort. Log the time.'
            : 'Assessment: longest comfortable continuous run. Stop at the first discomfort.',
    }));
  }

  let total = prevKm > 0 ? prevKm * 1.1 : Math.max(prev2Km, 5);
  // Hard cap: ≤ 30% over the 2-week-old week.
  if (prev2Km > 0) total = Math.min(total, prev2Km * 1.3);
  let note = `Weekly distance ${total.toFixed(1)} km (≤10% over last week's ${prevKm.toFixed(1)} km).`;
  if (deload) {
    total *= 0.7;
    note = 'Deload week: easy runs only, about 30% less distance.';
  }
  if (pain) {
    total *= 0.5;
    note = 'Run pain flagged recently: volume −50% and easy runs only until 2 pain-free runs.';
  }

  // Long run: grows 0.5-1 km from the longest recent run; repeats if last Sunday was missed.
  const longs = history.filter((r) => r.runType === 'long').sort((a, b) => b.date.localeCompare(a.date));
  const lastLong = longs[0];
  const lastSunday = addDays(weekMonday, -1);
  const missedLong = !runs.some((r) => r.date === lastSunday && r.runType === 'long');
  let longKm = lastLong ? (missedLong ? lastLong.distanceKm : lastLong.distanceKm + 0.5) : total * SPLIT.long;
  if (deload || pain) longKm = Math.min(longKm, total * SPLIT.long);
  else if (missedLong && lastLong) longKm = Math.min(lastLong.distanceKm, 10);
  else longKm = Math.min(longKm, 10, Math.max(total * 0.6, 2));

  const rest = Math.max(0, total - longKm);
  return days.map(({ date, runType }) => {
    const type: RunType = (pain || deload) && runType === 'tempo' ? 'easy' : runType;
    const km = runType === 'long' ? longKm : rest * (runType === 'easy' ? 0.55 : 0.45);
    let n = note;
    if (runType === 'long' && missedLong && lastLong) n = `Last long run was missed: repeat ${lastLong.distanceKm} km instead of adding distance.`;
    return { date, runType: type, distanceKm: Math.max(1.5, Math.round(km * 10) / 10), runWalk, note: n };
  });
}

/** PRD 4.4: warn if a week jumps more than 10% over the previous week. */
export function distanceWarning(prevWeekKm: number, thisWeekKm: number): string | null {
  if (prevWeekKm <= 0) return null;
  const jump = (thisWeekKm - prevWeekKm) / prevWeekKm;
  if (jump > 0.1) return `This week is ${Math.round(jump * 100)}% over last week. Keep increases at 10% or less to protect shins and knees.`;
  return null;
}

export { weekStart };
