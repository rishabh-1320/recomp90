import { describe, expect, it } from 'vitest';
import { runEngine, planSession } from '../engine';
import { baseInput, session, sets } from './helpers';
import { addDays, weekday } from '../dates';
import { TEMPLATES } from '../knowledge/templates';
import type { EngineInput, SessionLog, TemplateId } from '../types';

describe('runEngine', () => {
  it('builds a Mon-Sun week with Monday rest and A/B/C + 3 runs', () => {
    const out = runEngine(baseInput('2027-01-05'));
    expect(out.week).toHaveLength(7);
    expect(out.week[0].slot.kind).toBe('rest');
    expect(out.week.filter((d) => d.slot.kind === 'gym')).toHaveLength(3);
    expect(out.week.filter((d) => d.run)).toHaveLength(3);
    expect(out.programWeek).toBe(1);
    const tue = out.week[1];
    expect(tue.status).toBe('today');
    expect(tue.session?.exercises.every((e) => e.assessment)).toBe(true);
    const wed = out.week[2];
    expect(wed.kcalTarget - out.week[1].kcalTarget).toBe(250);
  });

  it('pauses all training on a medical red flag', () => {
    const input = baseInput('2027-01-05');
    input.checkIns.push({ date: '2027-01-05', medicalRedFlag: true });
    const out = runEngine(input);
    expect(out.paused).not.toBeNull();
    expect(out.week.every((d) => !d.session && !d.run)).toBe(true);
    expect(out.decisions[0]).toMatchObject({ ruleId: 'safety.pause', tier: 1 });
  });

  it('marks past days missed or done', () => {
    const input = baseInput('2027-01-09');
    input.sessions.push(session('2027-01-05', 'A', sets('bb_bench', 30, [8, 8, 8])));
    const out = runEngine(input);
    expect(out.week[1].status).toBe('done');
    expect(out.week[3].status).toBe('missed');
  });
});

/** Simulated athlete: 16 weeks with a travel gap, illness and good/bad weeks. */
function simulate(): { input: EngineInput; benchLoads: number[] } {
  const start = '2027-01-04';
  const input = baseInput(start, start);
  const benchLoads: number[] = [];
  for (let day = 0; day < 16 * 7; day++) {
    const date = addDays(start, day);
    input.today = date;
    const wk = Math.floor(day / 7);
    const travel = wk === 6; // gap week
    input.checkIns.push({ date, weightKg: 92 - day * 0.05, sleepHours: wk === 9 ? 5 : 7.5, intakeKcal: 2200 });
    const slot = input.profile.weekLayout[weekday(date)];
    if (slot.kind !== 'gym' || travel) continue;
    const plan = planSession(input, { date, templateId: slot.templateId as TemplateId });
    const logged: SessionLog = session(
      date,
      slot.templateId as TemplateId,
      plan.exercises.flatMap((e) =>
        Array.from({ length: e.sets }, (_, i) => ({
          exerciseId: e.exerciseId,
          setNo: i + 1,
          weightKg: e.loadKg ?? 0,
          // Athlete hits target reps, and the top of the range every other session.
          reps: day % 14 < 7 ? e.repMax : e.targetReps,
          rir: e.targetRir,
        })),
      ),
    );
    input.sessions.push(logged);
    const bench = plan.exercises.find((e) => e.exerciseId === 'bb_bench');
    if (bench) benchLoads.push(bench.loadKg ?? 0);
  }
  return { input, benchLoads };
}

describe('simulated 16 weeks', () => {
  const { input, benchLoads } = simulate();
  it('bench load trends up and never jumps > 10% (or one step) per session', () => {
    expect(benchLoads[benchLoads.length - 1]).toBeGreaterThan(benchLoads[0]);
    for (let i = 1; i < benchLoads.length; i++) {
      const jump = benchLoads[i] - benchLoads[i - 1];
      expect(jump <= Math.max(2.5, benchLoads[i - 1] * 0.1)).toBe(true);
    }
  });
  it('program week paused during the travel week', () => {
    const out = runEngine(input);
    expect(out.programWeek).toBeLessThan(17);
    expect(out.programWeek).toBeGreaterThan(12);
  });
  it('every planned session fits the 60-minute window', () => {
    const out = runEngine(input);
    for (const d of out.week) if (d.session) expect(d.session.estimatedMinutes).toBeLessThanOrEqual(60);
    for (const t of ['A', 'B', 'C'] as const) expect(TEMPLATES[t].slots.length).toBeGreaterThan(0);
  });
  it('lift summaries exist for trained lifts', () => {
    const out = runEngine(input);
    const bench = out.lifts.find((l) => l.exerciseId === 'bb_bench');
    expect(bench?.points.length).toBeGreaterThan(10);
  });
});

describe('day overrides', () => {
  it('moves a missed Tuesday session to Wednesday and marks Tuesday skipped', () => {
    const input = baseInput('2027-01-06');
    input.dayOverrides = {
      '2027-01-05': { slot: { kind: 'gym', templateId: 'A' }, reason: 'movedAway' },
      '2027-01-06': { slot: { kind: 'gym', templateId: 'A' }, reason: 'movedHere', note: 'from Tue' },
    };
    const out = runEngine(input);
    expect(out.week[1].status).toBe('skipped');
    expect(out.week[2].slot).toEqual({ kind: 'gym', templateId: 'A' });
    expect(out.week[2].session?.templateId).toBe('A');
    expect(out.week.filter((d) => d.run)).toHaveLength(2);
  });
});

describe('lift summaries', () => {
  it('skip bodyweight-only exercises', () => {
    const input = baseInput('2027-01-09');
    input.sessions.push(session('2027-01-05', 'A', [...sets('hanging_leg_raise', 0, [12, 12]), ...sets('bb_bench', 30, [8])]));
    const out = runEngine(input);
    expect(out.lifts.map((l) => l.exerciseId)).toEqual(['bb_bench']);
  });
});
