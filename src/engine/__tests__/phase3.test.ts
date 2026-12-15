import { describe, expect, it } from 'vitest';
import { proposeGoals, evaluateGoal, cycleOf } from '../models/goals';
import { plateauOffers, dislikedExercises, lowAdherence, dietBreakDue, tuneParams } from '../models/coaching';
import { runEngine, planSession } from '../engine';
import { blockPosition } from '../models/program';
import { DEFAULT_PARAMS } from '../knowledge/defaults';
import { addDays } from '../dates';
import { baseInput, session, sets } from './helpers';

describe('bi-weekly goals', () => {
  it('cycles are 14 days from program start', () => {
    expect(cycleOf('2027-01-04', '2027-01-20')).toMatchObject({ index: 1, start: '2027-01-18', end: '2027-01-31' });
  });
  it('proposes performance, habit and body goals', () => {
    const input = baseInput('2027-01-18', '2027-01-04');
    input.sessions.push(session('2027-01-05', 'A', sets('bb_bench', 40, [8, 8, 8])));
    const g = proposeGoals(input, '2027-01-18');
    expect(g.map((x) => x.kind)).toEqual(['performance', 'habit', 'body']);
    expect(g[0].metric).toMatchObject({ type: 'liftLoad', exerciseId: 'bb_bench', loadKg: 42.5 });
  });
  it('falls back to a long-run goal with no lifts', () => {
    const g = proposeGoals(baseInput('2027-01-18', '2027-01-04'), '2027-01-18');
    expect(g[0].metric.type).toBe('longRun');
  });
  it('evaluates a lift goal as hit', () => {
    const input = baseInput('2027-01-25', '2027-01-04');
    input.sessions.push(session('2027-01-19', 'A', sets('bb_bench', 42.5, [8, 8, 7])));
    const r = evaluateGoal({ id: 'p', kind: 'performance', title: '', metric: { type: 'liftLoad', exerciseId: 'bb_bench', loadKg: 42.5, reps: 8 } }, input, '2027-01-18', '2027-01-31');
    expect(r.hit).toBe(true);
  });
  it('assisted lift goal: lower assist is better', () => {
    const input = baseInput('2027-01-25', '2027-01-04');
    input.sessions.push(session('2027-01-19', 'A', sets('assisted_pullup', 35, [8, 8])));
    const r = evaluateGoal({ id: 'p', kind: 'performance', title: '', metric: { type: 'liftLoad', exerciseId: 'assisted_pullup', loadKg: 35, reps: 8 } }, input, '2027-01-18', '2027-01-31');
    expect(r.hit).toBe(true);
  });
  it('pauses (not fails) a performance goal after a pain flag', () => {
    const input = baseInput('2027-01-25', '2027-01-04');
    input.sessions.push(session('2027-01-19', 'A', sets('bb_bench', 40, [8], 2, { painFlag: true })));
    const r = evaluateGoal({ id: 'p', kind: 'performance', title: '', metric: { type: 'liftLoad', exerciseId: 'bb_bench', loadKg: 42.5, reps: 8 } }, input, '2027-01-18', '2027-01-31');
    expect(r.paused).toBe(true);
  });
  it('counts weigh-ins', () => {
    const input = baseInput('2027-01-31', '2027-01-04');
    for (let i = 0; i < 10; i++) input.checkIns.push({ date: addDays('2027-01-18', i), weightKg: 91 });
    const r = evaluateGoal({ id: 'h', kind: 'habit', title: '', metric: { type: 'weighIns', days: 10 } }, input, '2027-01-18', '2027-01-31');
    expect(r).toMatchObject({ value: 10, hit: true });
  });
});

describe('coaching rules', () => {
  it('plateau offers only for stalled lifts without fatigue', () => {
    const lifts = [{ exerciseId: 'bb_bench', status: 'stalled' as const }, { exerciseId: 'bb_squat', status: 'progressing' as const }];
    const o = plateauOffers(lifts, false);
    expect(o).toHaveLength(1);
    expect(o[0].options.map((x) => x.id)).toEqual(['swap', 'pause', 'audit']);
    expect(plateauOffers(lifts, true)).toHaveLength(0);
  });
  it('detects an exercise swapped away 3 times', () => {
    const s = [1, 2, 3].map((i) => session(addDays('2027-02-01', i * 7), 'A', sets('hack_squat', 60, [8], 2, { swappedFrom: 'bb_squat' })));
    expect(dislikedExercises(s, '2027-03-01')[0]).toMatchObject({ exerciseId: 'bb_squat', count: 3, mostUsedSwap: 'hack_squat' });
  });
  it('low adherence after 3 weeks under 67%', () => {
    const input = baseInput('2027-02-15', '2027-01-04');
    input.sessions = ['2027-01-26', '2027-02-02', '2027-02-09'].map((d) => session(d, 'A', []));
    expect(lowAdherence(input)).toBe(true);
  });
  it('diet break due after 12 weeks', () => {
    expect(dietBreakDue(baseInput(addDays('2027-01-04', 84), '2027-01-04'))).toBe(true);
    expect(dietBreakDue(baseInput(addDays('2027-01-04', 50), '2027-01-04'))).toBe(false);
  });
  it('tunes RIR bias from to-failure tests, with shrinkage', () => {
    const input = baseInput('2027-01-20', '2027-01-04');
    input.sessions.push(session('2027-01-16', 'C', sets('cable_lateral', 5, [18], 0, { failureTest: true, predictedReps: 15 })));
    const r = tuneParams(input);
    expect(r.params.rirBias).toBe(1); // 3 × 1/3 = 1
    expect(r.changes[0]).toMatch(/RIR correction/);
  });
  it('tunes minutes per set slowly (≤10% per week)', () => {
    const input = baseInput('2027-02-01', '2027-01-04');
    input.sessions = [0, 2, 4, 7].map((d) => session(addDays('2027-01-05', d), 'A', sets('bb_bench', 40, Array(20).fill(8)), { durationMin: 75 }));
    const r = tuneParams(input);
    expect(r.params.minutesPerSet.compound).toBeLessThanOrEqual(DEFAULT_PARAMS.minutesPerSet.compound * 1.1 + 1e-9);
    expect(r.params.minutesPerSet.compound).toBeGreaterThan(DEFAULT_PARAMS.minutesPerSet.compound);
  });
});

describe('engine integration', () => {
  it('standing swaps apply until their end date', () => {
    const input = baseInput('2027-01-05');
    input.profile.exerciseSwaps = { bb_squat: { exerciseId: 'hack_squat', until: '2027-01-20' } };
    const s = planSession(input, { date: '2027-01-05', templateId: 'A' });
    expect(s.exercises.find((e) => e.slotExerciseId === 'bb_squat')?.exerciseId).toBe('hack_squat');
    const later = planSession({ ...input, today: '2027-01-26' }, { date: '2027-01-26', templateId: 'A' });
    expect(later.exercises.find((e) => e.slotExerciseId === 'bb_squat')?.exerciseId).toBe('bb_squat');
  });
  it('every third block ends with a test week', () => {
    expect(blockPosition(15, DEFAULT_PARAMS)).toMatchObject({ block: 3, isDeload: true });
  });
  it('diet break sets targets to maintenance', () => {
    const input = baseInput('2027-01-05');
    const normal = runEngine(input).week[1].kcalTarget;
    input.profile.maintenanceUntil = '2027-01-19';
    const out = runEngine(input);
    expect(out.maintenance).toBe(true);
    expect(out.week[1].kcalTarget).toBeGreaterThan(normal);
  });
  it('outputs a goal cycle with 3 proposals', () => {
    const out = runEngine(baseInput('2027-01-05'));
    expect(out.goalCycle.proposed).toHaveLength(3);
  });
});

describe('adjustGoal', () => {
  it('moves targets one step and keeps the title in sync', async () => {
    const { adjustGoal } = await import('../models/goals');
    const g = adjustGoal({ id: 'h', kind: 'habit', title: '', metric: { type: 'weighIns', days: 10 } }, 1);
    expect(g.metric).toEqual({ type: 'weighIns', days: 11 });
    expect(g.title).toBe('Weigh in 11 of 14 mornings');
    const w = adjustGoal({ id: 'b', kind: 'body', title: '', metric: { type: 'weightTrend', targetKg: 90 } }, 1);
    expect((w.metric as { targetKg: number }).targetKg).toBe(89.8);
  });
});

describe('pullupCountdown', () => {
  it('estimates weeks to an unassisted pull-up', async () => {
    const { pullupCountdown } = await import('../models/coaching');
    const mk = (date: string, kg: number) => ({ id: date, date, templateId: 'B' as const, mode: 'standard' as const, loggedLive: true, sets: [{ exerciseId: 'assisted_pullup', setNo: 1, weightKg: kg, reps: 8, rir: 2 }] });
    const r = pullupCountdown([mk('2027-01-01', 30), mk('2027-01-29', 22)], '2027-02-01');
    expect(r?.assistKg).toBe(22);
    expect(r?.kgPerWeek).toBe(2);
    expect(r?.weeksLeft).toBe(11);
  });
});
