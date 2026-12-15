import type { DaySlot, Decision, EngineInput, ISODate, SessionLog, TunableParams } from '../types';
import { addDays, diffDays, weekStart } from '../dates';
import { getExercise, EXERCISES } from '../knowledge/exercises';
import type { LiftStatus } from './strength';

/**
 * Coaching rules that sit on top of the core models:
 * plateau breaker (PRD 6.2.3), disliked exercises (design tier 7), low-adherence plan shape,
 * diet break, and slow self-tuning of RIR bias and minutes per set (design Rev 2, item 4).
 */

export interface PlateauOffer {
  exerciseId: string;
  name: string;
  options: { id: 'swap' | 'pause' | 'audit'; label: string; detail: string; swapTo?: string }[];
}

export function plateauOffers(lifts: { exerciseId: string; status: LiftStatus }[], hasFatigueSignal: boolean): PlateauOffer[] {
  if (hasFatigueSignal) return [];
  return lifts
    .filter((l) => l.status === 'stalled' && EXERCISES[l.exerciseId])
    .map((l) => {
      const ex = getExercise(l.exerciseId);
      const alt = ex.swaps.tier1[0];
      return {
        exerciseId: l.exerciseId,
        name: ex.name,
        options: [
          ...(alt ? [{ id: 'swap' as const, label: `Swap to ${getExercise(alt).name} for 3 weeks`, detail: 'A new variation restarts progress; the original comes back after.', swapTo: alt }] : []),
          { id: 'pause', label: 'Add a 1-second pause at the stretch', detail: 'Same weight, harder reps. Progress resumes from there.' },
          { id: 'audit', label: 'Check sleep and protein first', detail: 'Stalls often come from short sleep or low protein, not the program.' },
        ],
      };
    });
}

/** Exercises swapped away from 3+ times in the last 8 weeks. */
export function dislikedExercises(sessions: SessionLog[], today: ISODate): { exerciseId: string; count: number; mostUsedSwap: string }[] {
  const counts = new Map<string, Map<string, number>>();
  for (const s of sessions) {
    if (diffDays(today, s.date) > 56) continue;
    const seen = new Set<string>();
    for (const set of s.sets) {
      if (!set.swappedFrom || seen.has(set.swappedFrom)) continue;
      seen.add(set.swappedFrom);
      const m = counts.get(set.swappedFrom) ?? new Map();
      m.set(set.exerciseId, (m.get(set.exerciseId) ?? 0) + 1);
      counts.set(set.swappedFrom, m);
    }
  }
  return [...counts.entries()]
    .map(([id, m]) => {
      const total = [...m.values()].reduce((a, b) => a + b, 0);
      const top = [...m.entries()].sort((a, b) => b[1] - a[1])[0][0];
      return { exerciseId: id, count: total, mostUsedSwap: top };
    })
    .filter((x) => x.count >= 3);
}

/** Share of planned gym sessions done, per week, for the last 3 full weeks. */
export function lowAdherence(input: EngineInput): boolean {
  const thisMon = weekStart(input.today);
  if (diffDays(thisMon, input.profile.programStart) < 21) return false;
  const gymDays = input.profile.weekLayout.filter((d) => d.kind === 'gym').length;
  let low = 0;
  for (let w = 1; w <= 3; w++) {
    const from = addDays(thisMon, -7 * w);
    const n = input.sessions.filter((s) => s.date >= from && s.date <= addDays(from, 6)).length;
    if (n / gymDays < 0.67) low++;
  }
  return low === 3;
}

/** Lighter plan shape: 2 gym (A, B alternate is not needed; keep A and C) + 2 runs. */
export const LIGHT_LAYOUT: DaySlot[] = [
  { kind: 'run', runType: 'long' },
  { kind: 'rest' },
  { kind: 'gym', templateId: 'A' },
  { kind: 'rest' },
  { kind: 'run', runType: 'easy' },
  { kind: 'gym', templateId: 'C' },
  { kind: 'rest' },
];

/** Diet fatigue: 12+ weeks in a deficit -> offer 1-2 weeks at maintenance. */
export function dietBreakDue(input: EngineInput): boolean {
  if (input.profile.goal !== 'recomp' || input.profile.lossRatePerWeek <= 0) return false;
  if (input.profile.maintenanceUntil && input.profile.maintenanceUntil >= input.today) return false;
  const lastBreakEnd = input.profile.maintenanceUntil ?? input.profile.programStart;
  return diffDays(input.today, lastBreakEnd) >= 84;
}

export interface TuneResult {
  params: TunableParams;
  changes: string[];
}

const DEFAULT_MPS = { compound: 2.5, isolation: 1.75, supersetPair: 2.5 };
const shrink = (n: number) => n / (n + 10);
const limit = (prev: number, next: number, def: number) => {
  const capped = Math.max(prev * 0.9, Math.min(prev * 1.1, next));
  return Math.max(def * 0.5, Math.min(def * 2, capped));
};

/**
 * Weekly self-tuning. Only clean, live-logged sessions count. Values shrink toward defaults
 * (weight n/(n+10)), move ≤ 10% per week and stay within 0.5×-2× of the default.
 */
export function tuneParams(input: EngineInput): TuneResult {
  const p = input.params;
  const changes: string[] = [];
  const next: TunableParams = { ...p, minutesPerSet: { ...p.minutesPerSet } };

  // Minutes per set from live sessions (duration ÷ working sets, after 5 min warm-up).
  const live = input.sessions.filter((s) => s.loggedLive && s.durationMin && s.sets.length >= 6 && s.mode === 'standard');
  if (live.length >= 3) {
    const perSet = live.map((s) => (s.durationMin! - 5) / s.sets.length);
    const observed = perSet.reduce((a, b) => a + b, 0) / perSet.length;
    const ratio = observed / ((DEFAULT_MPS.compound + DEFAULT_MPS.isolation) / 2);
    const w = shrink(live.length);
    for (const k of ['compound', 'isolation', 'supersetPair'] as const) {
      const target = DEFAULT_MPS[k] * (1 - w + w * ratio);
      const v = Math.round(limit(p.minutesPerSet[k], target, DEFAULT_MPS[k]) * 100) / 100;
      if (Math.abs(v - p.minutesPerSet[k]) >= 0.05) {
        next.minutesPerSet[k] = v;
        changes.push(`Minutes per ${k} set ${p.minutesPerSet[k]} → ${v} (from ${live.length} timed sessions).`);
      }
    }
  }

  // RIR bias from to-failure calibration sets: actual reps − predicted reps.
  const tests = input.sessions.flatMap((s) => s.sets.filter((x) => x.failureTest && x.predictedReps != null).map((x) => x.reps - x.predictedReps!));
  if (tests.length) {
    const mean = tests.reduce((a, b) => a + b, 0) / tests.length;
    const w = tests.length / (tests.length + 2);
    const bias = Math.round(Math.max(-1, Math.min(3, w * mean)) * 2) / 2;
    if (bias !== p.rirBias) {
      next.rirBias = bias;
      changes.push(`RIR correction ${p.rirBias} → ${bias}: on ${tests.length} to-failure test set(s) you did ${mean.toFixed(1)} more reps than predicted.`);
    }
  }
  return { params: next, changes };
}

export function coachingDecisions(input: EngineInput, offers: PlateauOffer[]): Decision[] {
  const out: Decision[] = [];
  for (const o of offers) out.push({ ruleId: 'progression.plateau', tier: 5, date: input.today, explanation: `${o.name} has stalled for 3 sessions. Pick a plateau breaker on the Progress tab.`, target: o.exerciseId });
  for (const d of dislikedExercises(input.sessions, input.today))
    if (!input.profile.exerciseSwaps?.[d.exerciseId])
      out.push({ ruleId: 'preferences.disliked', tier: 7, date: input.today, explanation: `You swapped away from ${getExercise(d.exerciseId).name} ${d.count} times. Make ${getExercise(d.mostUsedSwap).name} permanent in Coach settings.`, target: d.exerciseId });
  if (lowAdherence(input)) out.push({ ruleId: 'consistency.lowAdherence', tier: 4, date: input.today, explanation: 'Under 2 of 3 gym sessions for 3 weeks. A lighter 2 gym + 2 run week is available in Coach settings.' });
  if (dietBreakDue(input)) out.push({ ruleId: 'nutrition.dietBreak', tier: 6, date: input.today, explanation: '12 weeks in a deficit. A 1–2 week maintenance break is available in Coach settings.' });
  return out;
}

/** Pull-up assist countdown: kg of assistance left and a rough ETA from the last 6 weeks' trend. */
export function pullupCountdown(sessions: SessionLog[], today: ISODate): { assistKg: number; kgPerWeek: number | null; weeksLeft: number | null } | null {
  const pts = sessions
    .map((s) => {
      const sets = s.sets.filter((x) => x.exerciseId === 'assisted_pullup' && !x.warmup && x.reps >= 5);
      return sets.length ? { date: s.date, kg: Math.min(...sets.map((x) => x.weightKg)) } : null;
    })
    .filter((p): p is { date: ISODate; kg: number } => !!p)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!pts.length) return null;
  const last = pts[pts.length - 1];
  const window = pts.filter((p) => diffDays(today, p.date) <= 42);
  const first = window[0] ?? last;
  const weeks = diffDays(last.date, first.date) / 7;
  const kgPerWeek = weeks >= 2 ? (first.kg - last.kg) / weeks : null;
  const weeksLeft = kgPerWeek && kgPerWeek > 0 ? Math.ceil(last.kg / kgPerWeek) : null;
  return { assistKg: last.kg, kgPerWeek: kgPerWeek == null ? null : Math.round(kgPerWeek * 10) / 10, weeksLeft };
}
