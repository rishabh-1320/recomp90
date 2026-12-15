import { describe, expect, it } from 'vitest';
import { readinessScore, sleepDebt } from '../models/readiness';
import { gapAdjustment } from '../models/gaps';
import { loadState, ewma } from '../models/load';
import { estimateEnergy, mifflinBmr, weightTrend } from '../models/energy';
import { bodyCompSignal } from '../models/bodycomp';
import { blockPosition, programWeek, rirOffset, targetRirFor } from '../models/program';
import { hardSetsByMuscle } from '../models/volume';
import { DEFAULT_PARAMS, defaultProfile } from '../knowledge/defaults';
import { addDays } from '../dates';
import type { DailyCheckIn } from '../types';
import { session, sets } from './helpers';

describe('readiness', () => {
  const base = { targetMuscles: ['quads', 'chest'] as const, normalSleepH: 7.5, loadRatio: 1, baselineRhr: 60 };
  it('good sleep and green rating -> green', () => {
    const r = readinessScore({ ...base, targetMuscles: [...base.targetMuscles], inputs: { rating: 'green', sleepHours: 7.5, energy: 4 } });
    expect(r.color).toBe('green');
  });
  it('short sleep + sore target muscles -> not green', () => {
    const r = readinessScore({ ...base, targetMuscles: [...base.targetMuscles], inputs: { sleepHours: 5, energy: 2, soreness: { quads: 3 } } });
    expect(r.color).not.toBe('green');
    expect(r.reasons.length).toBeGreaterThan(0);
  });
  it('self-rated Red is never scored above Red', () => {
    const r = readinessScore({ ...base, targetMuscles: [], inputs: { rating: 'red', sleepHours: 8, energy: 5 } });
    expect(r.color).toBe('red');
  });
  it('no inputs -> green with low confidence', () => {
    const r = readinessScore({ ...base, targetMuscles: [], loadRatio: null, baselineRhr: null, inputs: {} });
    expect(r.confidence).toBe('low');
  });
  it('detects sleep debt (3 of 5 nights under 6 h)', () => {
    const c: DailyCheckIn[] = [5, 5.5, 7, 5, 8].map((h, i) => ({ date: addDays('2027-02-10', -i), sleepHours: h }));
    expect(sleepDebt(c, '2027-02-10')).toBe(true);
  });
});

describe('gap model', () => {
  it('follows the design table', () => {
    expect(gapAdjustment(3).level).toBe('none');
    expect(gapAdjustment(9)).toMatchObject({ level: 'short', setDelta: -1, loadFactor: 1 });
    expect(gapAdjustment(20)).toMatchObject({ level: 'medium', loadFactor: 0.9 });
    expect(gapAdjustment(40)).toMatchObject({ level: 'long', loadFactor: 0.8, retest: true });
    expect(gapAdjustment(70).level).toBe('restart');
  });
});

describe('load model', () => {
  it('ewma of constant series approaches the constant', () => {
    expect(ewma(new Array(100).fill(300), 7)).toBeCloseTo(300, 0);
  });
  it('ratio is null before 3 weeks of history and rises with a spike', () => {
    const today = '2027-03-01';
    const steady = Array.from({ length: 30 }, (_, i) => session(addDays(today, -40 + i * 1), 'A', [], { sessionRpe: 5, durationMin: 50 }));
    expect(loadState(steady.slice(0, 2), [], addDays(today, -38)).ratio).toBeNull();
    const spike = Array.from({ length: 7 }, (_, i) => session(addDays(today, -i), 'A', [], { sessionRpe: 9, durationMin: 90 }));
    const r = loadState([...steady, ...spike], [], today).ratio!;
    expect(r).toBeGreaterThan(1.3);
  });
});

describe('energy model', () => {
  const profile = defaultProfile('2027-01-04');
  it('Mifflin-St Jeor matches the design doc (~1,910 kcal at 92 kg, 26 y)', () => {
    const bmr = mifflinBmr({ ...profile, birthYear: 2001 }, 92, '2027-01-04');
    expect(bmr).toBeGreaterThan(1880);
    expect(bmr).toBeLessThan(1940);
  });
  it('baseline period keeps the starting estimate for 3 weeks', () => {
    const e = estimateEnergy({ profile, params: DEFAULT_PARAMS, checkIns: [], waterEvents: [], today: '2027-01-15' });
    expect(e.phase).toBe('baseline');
    expect(e.targetKcal).toBeGreaterThan(1900);
    expect(e.targetKcal).toBeLessThan(2400);
  });
  it('weight trend smooths daily noise', () => {
    const c: DailyCheckIn[] = Array.from({ length: 30 }, (_, i) => ({ date: addDays('2027-01-04', i), weightKg: 92 + (i % 2 ? 1 : -1) }));
    const t = weightTrend(c, '2027-01-04', '2027-02-02', 92);
    expect(Math.abs(t[t.length - 1].trend - 92)).toBeLessThan(0.6);
  });
  it('adapts TDEE downward when weight is stable on lower intake', () => {
    const checkIns: DailyCheckIn[] = Array.from({ length: 60 }, (_, i) => ({ date: addDays('2027-01-04', i), weightKg: 92, intakeKcal: 2300 }));
    const e = estimateEnergy({ profile, params: DEFAULT_PARAMS, checkIns, waterEvents: [], today: addDays('2027-01-04', 59) });
    expect(e.phase).toBe('adaptive');
    expect(e.tdee).toBeLessThan(2650);
    expect(e.tdee).toBeGreaterThan(2300);
  });
  it('freezes for 2 weeks after a water-shifting event', () => {
    const today = addDays('2027-01-04', 40);
    const e = estimateEnergy({ profile, params: DEFAULT_PARAMS, checkIns: [], waterEvents: [{ date: addDays(today, -5), kind: 'creatineStart' }], today });
    expect(e.phase).toBe('frozen');
  });
  it('caps weekly target change at 150 kcal', () => {
    const e = estimateEnergy({ profile, params: DEFAULT_PARAMS, checkIns: [], waterEvents: [], today: '2027-01-15', prevTargetKcal: 2600 });
    expect(e.targetKcal).toBeGreaterThanOrEqual(2450);
  });
});

describe('body composition signal', () => {
  it('reads recomp on track', () => {
    expect(bodyCompSignal({ weightPctPerWeek: -0.5, waistCmPerWeek: -0.3, strengthPctPerWeek: 1 }).action).toBe('keep');
  });
  it('flags too-fast loss', () => {
    expect(bodyCompSignal({ weightPctPerWeek: -1.4, waistCmPerWeek: -0.5, strengthPctPerWeek: -1 }).kcalChange).toBe(150);
  });
  it('flags a stall', () => {
    expect(bodyCompSignal({ weightPctPerWeek: 0, waistCmPerWeek: 0, strengthPctPerWeek: 0 }).kcalChange).toBe(-150);
  });
});

describe('program week drift', () => {
  it('advances only on weeks with 2+ gym sessions', () => {
    const start = '2027-01-04'; // Monday
    const s = [
      session('2027-01-05', 'A', []),
      session('2027-01-07', 'B', []), // week 1: 2 sessions -> advance
      session('2027-01-12', 'A', []), // week 2: 1 session -> pause
      session('2027-01-19', 'A', []),
      session('2027-01-21', 'B', []),
      session('2027-01-23', 'C', []), // week 3: 3 -> advance
    ];
    expect(programWeek(start, s, '2027-01-26')).toBe(3);
  });
  it('places a deload after the accumulation weeks', () => {
    expect(blockPosition(5, DEFAULT_PARAMS)).toMatchObject({ block: 1, blockWeek: 5, isDeload: true });
    expect(blockPosition(6, DEFAULT_PARAMS)).toMatchObject({ block: 2, blockWeek: 1, isDeload: false });
  });
  it('RIR floors hold for compounds and isolations', () => {
    expect(targetRirFor(1, 'compound', rirOffset(2, 4), false)).toBe(1);
    expect(targetRirFor(0, 'isolation', rirOffset(2, 4), false)).toBe(0);
    expect(targetRirFor(1, 'compound', 0, true)).toBe(3);
  });
});

describe('volume', () => {
  it('credits indirect work by stimulus fraction', () => {
    const v = hardSetsByMuscle([session('2027-01-05', 'A', [...sets('cs_db_row', 15, [10, 10, 10, 10])])]);
    expect(v.upperBack).toBe(4);
    expect(v.biceps).toBe(2);
  });
});
