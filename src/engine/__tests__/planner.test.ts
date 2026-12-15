import { describe, expect, it } from 'vitest';
import { buildSession, estimateMinutes, type SessionContext } from '../planner/session';
import { planWeekRuns, distanceWarning } from '../planner/runs';
import { missedGymOptions, eveningFallback } from '../planner/reschedule';
import { DEFAULT_PARAMS, defaultProfile } from '../knowledge/defaults';
import { session, sets } from './helpers';
import type { RunLog } from '../types';

const ctx = (over: Partial<SessionContext> = {}): SessionContext => ({
  date: '2027-02-09',
  templateId: 'A',
  mode: 'standard',
  readiness: 'green',
  history: [],
  bodyWeightKg: 92,
  params: DEFAULT_PARAMS,
  programWeek: 3,
  block: 1,
  blockWeek: 3,
  rirOffset: 0,
  deload: false,
  sleepDebt: false,
  ...over,
});

const lastWeekA = session('2027-02-02', 'A', [
  ...sets('bb_bench', 40, [8, 8, 8], 2),
  ...sets('bb_squat', 50, [8, 7, 7], 2),
  ...sets('assisted_pullup', 40, [8, 8, 8, 8], 1),
  ...sets('seated_leg_curl', 30, [12, 12, 12], 1),
  ...sets('hanging_leg_raise', 0, [12, 12, 12], 1),
  ...sets('cable_lateral', 5, [15, 15, 15], 0),
  ...sets('rope_pushdown', 20, [12, 12, 12], 0),
]);

const recent = [lastWeekA, session('2027-02-06', 'C', [])];

describe('session builder', () => {
  it('new user gets an assessment session that fits the time budget', () => {
    const s = buildSession(ctx({ programWeek: 1, blockWeek: 1, rirOffset: 1 }));
    expect(s.exercises.length).toBe(7);
    expect(s.exercises.every((e) => e.assessment)).toBe(true);
    expect(s.estimatedMinutes).toBeLessThanOrEqual(DEFAULT_PARAMS.sessionBudgetMin + 5);
  });

  it('progresses from last session with explanations', () => {
    const s = buildSession(ctx({ history: recent }));
    const bench = s.exercises.find((e) => e.exerciseId === 'bb_bench')!;
    expect(bench.loadKg).toBe(42.5);
    expect(bench.last?.[0]).toMatchObject({ weightKg: 40, reps: 8 });
    expect(bench.warmups[0]).toEqual({ weightKg: 20, reps: 10 });
    expect(s.decisions.some((d) => d.ruleId === 'progression.double' && d.explanation.includes('Bench'))).toBe(true);
    const squat = s.exercises.find((e) => e.exerciseId === 'bb_squat')!;
    expect(squat.loadKg).toBe(50);
  });

  it('yellow readiness: −5% loads and 1 fewer set on leg compounds', () => {
    const s = buildSession(ctx({ history: recent, readiness: 'yellow' }));
    const squat = s.exercises.find((e) => e.exerciseId === 'bb_squat')!;
    expect(squat.sets).toBe(2);
    expect(squat.loadKg).toBe(47.5);
    expect(s.decisions.some((d) => d.ruleId === 'recovery.yellow')).toBe(true);
  });

  it('red readiness: technique session of 4 exercises × 2 sets at RIR 3', () => {
    const s = buildSession(ctx({ history: recent, readiness: 'red' }));
    expect(s.mode).toBe('technique');
    expect(s.exercises.length).toBeLessThanOrEqual(4);
    expect(s.exercises.every((e) => e.sets === 2 && e.targetRir === 3)).toBe(true);
  });

  it('deload halves sets and keeps RIR at 3+', () => {
    const s = buildSession(ctx({ history: recent, deload: true }));
    expect(s.mode).toBe('deload');
    const pull = s.exercises.find((e) => e.exerciseId === 'assisted_pullup')!;
    expect(pull.sets).toBe(2);
    expect(pull.targetRir).toBeGreaterThanOrEqual(3);
  });

  it('express mode uses the express list within 35 min', () => {
    const s = buildSession(ctx({ history: recent, mode: 'express' }));
    expect(s.exercises.map((e) => e.exerciseId)).toEqual(['bb_bench', 'bb_squat', 'assisted_pullup']);
    expect(s.estimatedMinutes).toBeLessThanOrEqual(DEFAULT_PARAMS.expressBudgetMin + 5);
  });

  it('gap of 20 days: −10% loads and −30% volume', () => {
    const s = buildSession(ctx({ history: recent, date: '2027-02-22' }));
    const pull = s.exercises.find((e) => e.exerciseId === 'assisted_pullup')!;
    expect(pull.sets).toBe(3);
    expect(s.decisions.some((d) => d.ruleId === 'consistency.gap')).toBe(true);
  });

  it('swaps away from an exercise flagged painful in the last 2 weeks', () => {
    const painful = session('2027-02-02', 'A', [...sets('bb_bench', 40, [8], 2, { painFlag: true })]);
    const s = buildSession(ctx({ history: [painful] }));
    expect(s.exercises[0].exerciseId).toBe('db_bench');
    expect(s.decisions.some((d) => d.ruleId === 'safety.jointPain' && d.tier === 1)).toBe(true);
  });

  it('user swap is respected without changing the template slot', () => {
    const s = buildSession(ctx({ history: recent, swaps: { bb_squat: 'hack_squat' } }));
    const sq = s.exercises.find((e) => e.slotExerciseId === 'bb_squat')!;
    expect(sq.exerciseId).toBe('hack_squat');
    expect(sq.assessment).toBe(true);
  });

  it('time budget trims low-priority sets first', () => {
    const tight = { ...DEFAULT_PARAMS, sessionBudgetMin: 35 };
    const s = buildSession(ctx({ history: recent, params: tight }));
    expect(estimateMinutes(s.exercises, tight)).toBeLessThanOrEqual(35);
    const bench = s.exercises.find((e) => e.exerciseId === 'bb_bench')!;
    expect(bench.sets).toBe(3);
    expect(s.decisions.some((d) => d.ruleId === 'constraints.timeBudget')).toBe(true);
  });

  it('sleep debt caps RIR at 2+', () => {
    const s = buildSession(ctx({ history: recent, sleepDebt: true }));
    expect(s.exercises.every((e) => e.targetRir >= 2)).toBe(true);
  });
});

describe('runs', () => {
  const days = [
    { date: '2027-02-10', runType: 'easy' as const },
    { date: '2027-02-12', runType: 'tempo' as const },
    { date: '2027-02-14', runType: 'long' as const },
  ];
  const run = (date: string, runType: RunLog['runType'], km: number, extra: Partial<RunLog> = {}): RunLog => ({ id: date, date, runType, distanceKm: km, durationMin: km * 7, ...extra });

  it('first week = assessment runs', () => {
    const r = planWeekRuns({ runs: [], weekMonday: '2027-02-08', programWeek: 1, deload: false, days });
    expect(r[1].distanceKm).toBe(1.6);
    expect(r.every((x) => x.runWalk)).toBe(true);
  });

  it('weekly distance grows ≤ 10%', () => {
    const prev = [run('2027-02-03', 'easy', 3), run('2027-02-05', 'tempo', 3), run('2027-02-07', 'long', 4)];
    const r = planWeekRuns({ runs: prev, weekMonday: '2027-02-08', programWeek: 5, deload: false, days });
    const total = r.reduce((a, x) => a + x.distanceKm, 0);
    expect(total).toBeLessThanOrEqual(10 * 1.1 + 0.2);
    expect(r[2].distanceKm).toBe(4.5);
  });

  it('missed long run repeats its last distance', () => {
    const prev = [run('2027-01-31', 'long', 5), run('2027-02-03', 'easy', 3), run('2027-02-05', 'tempo', 3)];
    const r = planWeekRuns({ runs: prev, weekMonday: '2027-02-08', programWeek: 5, deload: false, days });
    expect(r[2].distanceKm).toBe(5);
    expect(r[2].note).toMatch(/missed/);
  });

  it('run pain halves volume and removes tempo', () => {
    const prev = [run('2027-02-03', 'easy', 3), run('2027-02-05', 'tempo', 3, { pain: { shin: 4 } }), run('2027-02-07', 'long', 4)];
    const r = planWeekRuns({ runs: prev, weekMonday: '2027-02-08', programWeek: 5, deload: false, days });
    expect(r[1].runType).toBe('easy');
    expect(r.reduce((a, x) => a + x.distanceKm, 0)).toBeLessThan(7);
  });

  it('warns on a >10% weekly jump', () => {
    expect(distanceWarning(10, 12)).toMatch(/20%/);
    expect(distanceWarning(10, 10.5)).toBeNull();
  });
});

describe('rescheduler', () => {
  const layout = defaultProfile('2027-01-04').weekLayout;
  it('missed Tuesday A: default skip, shift to Wednesday only if no back-to-back gym', () => {
    // Thursday B still planned -> Wednesday would be back-to-back -> no shift offered.
    const opts = missedGymOptions({ missedDate: '2027-02-09', templateId: 'A', layout, restDay: 1, gymDates: ['2027-02-11', '2027-02-13'] });
    expect(opts[0]).toMatchObject({ id: 'skip', recommended: true });
    expect(opts.find((o) => o.id === 'shift')).toBeUndefined();
  });
  it('offers a shift when spacing allows', () => {
    const opts = missedGymOptions({ missedDate: '2027-02-09', templateId: 'A', layout, restDay: 1, gymDates: ['2027-02-13'] });
    expect(opts.find((o) => o.id === 'shift')?.toDate).toBe('2027-02-10');
  });
  it('never moves a session onto the long-run Sunday', () => {
    const opts = missedGymOptions({ missedDate: '2027-02-13', templateId: 'C', layout, restDay: 1, gymDates: [] });
    expect(opts.find((o) => o.id === 'shift')).toBeUndefined();
  });
  it('evening fallback needs 3 h before bed', () => {
    expect(eveningFallback({ finishHour: 19, bedHour: 23 }).allowed).toBe(true);
    expect(eveningFallback({ finishHour: 21, bedHour: 23 }).allowed).toBe(false);
  });
});
