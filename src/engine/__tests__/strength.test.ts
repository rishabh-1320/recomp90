import { describe, expect, it } from 'vitest';
import { e1rm, loadFor, liftStatus, effectiveLoad } from '../models/strength';
import { getExercise } from '../knowledge/exercises';
import { describePlates, platesPerSide } from '../models/plates';

describe('e1RM', () => {
  it('uses Epley with RIR', () => {
    expect(e1rm(60, 8, 2)).toBeCloseTo(80, 5);
    expect(loadFor(80, 8, 2)).toBeCloseTo(60, 5);
  });
  it('assisted lifts use body weight minus assistance', () => {
    expect(effectiveLoad(getExercise('assisted_pullup'), 40, 92)).toBe(52);
  });
  it('classifies lift status from 3-session trend', () => {
    const up = [60, 61, 62, 64, 66, 68].map((v, i) => ({ date: `2027-01-0${i + 1}`, e1rm: v }));
    expect(liftStatus(up).status).toBe('progressing');
    const flat = [60, 60, 60, 60, 60, 60].map((v, i) => ({ date: `2027-01-0${i + 1}`, e1rm: v }));
    expect(liftStatus(flat).status).toBe('stalled');
    const down = [70, 70, 70, 66, 65, 64].map((v, i) => ({ date: `2027-01-0${i + 1}`, e1rm: v }));
    expect(liftStatus(down).status).toBe('regressing');
    expect(liftStatus([]).status).toBe('new');
  });
});

describe('plate calculator', () => {
  it('matches the PRD example: 45 kg = 10 + 2.5 per side', () => {
    expect(platesPerSide(45).plates).toEqual([10, 2.5]);
    expect(describePlates(45)).toBe('10 + 2.5 kg per side');
  });
  it('handles empty bar and odd loads', () => {
    expect(describePlates(20)).toBe('Empty bar');
    expect(platesPerSide(101).remainderKg).toBeCloseTo(1, 5);
  });
});
