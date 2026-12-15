import { describe, expect, it } from 'vitest';
import { prescribe } from '../models/progression';
import { getExercise } from '../knowledge/exercises';
import { TEMPLATES } from '../knowledge/templates';
import { sets } from './helpers';

const slot = (id: string) => [...TEMPLATES.A.slots, ...TEMPLATES.B.slots, ...TEMPLATES.C.slots].find((s) => s.exerciseId === id)!;
const opts = { rirBias: 0, bodyWeightKg: 92, targetRir: 2 };

describe('progression', () => {
  it('new lift -> assessment from start load', () => {
    const p = prescribe(getExercise('bb_bench'), slot('bb_bench'), [], opts);
    expect(p.assessment).toBe(true);
    expect(p.loadKg).toBe(20);
  });

  it('double progression: +2.5 kg upper body when all sets hit top at target RIR', () => {
    const p = prescribe(getExercise('bb_bench'), slot('bb_bench'), sets('bb_bench', 40, [8, 8, 8], 2), opts);
    expect(p.ruleId).toBe('progression.double');
    expect(p.loadKg).toBe(42.5);
    expect(p.targetReps).toBe(6);
  });

  it('double progression: +5 kg lower body barbell when the jump is small enough', () => {
    const p = prescribe(getExercise('bb_squat'), slot('bb_squat'), sets('bb_squat', 80, [8, 8, 8], 2), opts);
    expect(p.loadKg).toBe(85);
  });

  it('light barbell squats use 2.5 kg jumps', () => {
    const p = prescribe(getExercise('bb_squat'), slot('bb_squat'), sets('bb_squat', 40, [8, 8, 8], 2), opts);
    expect(p.loadKg).toBe(42.5);
  });

  it('holds load and adds a rep when not all sets hit the top', () => {
    const p = prescribe(getExercise('bb_bench'), slot('bb_bench'), sets('bb_bench', 40, [8, 7, 6], 2), opts);
    expect(p.ruleId).toBe('progression.hold');
    expect(p.loadKg).toBe(40);
    expect(p.targetReps).toBe(7);
  });

  it('does not progress when RIR was below target', () => {
    const p = prescribe(getExercise('bb_bench'), slot('bb_bench'), sets('bb_bench', 40, [8, 8, 8], 0), opts);
    expect(p.ruleId).toBe('progression.hold');
  });

  it('micro-progression for small dumbbells: adds reps instead of a 50% jump', () => {
    const s = slot('db_lateral');
    const p = prescribe(getExercise('db_lateral'), s, sets('db_lateral', 5, [15, 15, 15, 15], 0), { ...opts, targetRir: 0 });
    expect(p.ruleId).toBe('progression.micro');
    expect(p.loadKg).toBe(5);
    expect(p.targetReps).toBe(16);
    expect(p.repCap).toBe(20);
  });

  it('micro-progression ends with a weight jump at the rep cap', () => {
    const s = slot('db_lateral');
    const p = prescribe(getExercise('db_lateral'), s, sets('db_lateral', 5, [20, 20, 20, 20], 0), { ...opts, targetRir: 0 });
    expect(p.ruleId).toBe('progression.double');
    expect(p.loadKg).toBe(7.5);
  });

  it('assisted pull-up progresses by reducing assistance', () => {
    const p = prescribe(getExercise('assisted_pullup'), slot('assisted_pullup'), sets('assisted_pullup', 40, [8, 8, 8, 8], 1), { ...opts, targetRir: 1 });
    expect(p.loadKg).toBe(35);
  });

  it('backs off 5% after failed sets below the rep range', () => {
    const p = prescribe(getExercise('bb_bench'), slot('bb_bench'), sets('bb_bench', 50, [6, 5, 4], 0), opts);
    expect(p.ruleId).toBe('progression.backoff');
    expect(p.loadKg).toBe(47.5);
  });

  it('far-too-easy sets are re-based from e1RM but capped at +10%', () => {
    const p = prescribe(getExercise('bb_bench'), slot('bb_bench'), sets('bb_bench', 40, [7, 7, 7], 5), opts);
    expect(p.ruleId).toBe('progression.tooEasy');
    expect(p.loadKg).toBeGreaterThan(40);
    expect(p.loadKg).toBeLessThanOrEqual(44);
  });

  it('applies RIR bias (beginner under-estimation)', () => {
    // Logged RIR 1 but bias +1 -> treated as 2, so progression fires.
    const p = prescribe(getExercise('bb_bench'), slot('bb_bench'), sets('bb_bench', 40, [8, 8, 8], 1), { ...opts, rirBias: 1 });
    expect(p.ruleId).toBe('progression.double');
  });

  it('missing RIR defaults to target', () => {
    const p = prescribe(getExercise('bb_bench'), slot('bb_bench'), sets('bb_bench', 40, [8, 8, 8], null), opts);
    expect(p.ruleId).toBe('progression.double');
  });
});
