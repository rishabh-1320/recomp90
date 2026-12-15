import { describe, expect, it } from 'vitest';
import { buildDayMeals, estimateIntake, intakeFromDailyAnswer, OIL_BUFFER_KCAL, type MealLog } from '../planner/nutrition';
import { nutritionReview, mealAdherence } from '../models/review';
import { defaultProfile } from '../knowledge/defaults';
import { FOODS, MODE_MEALS, SLOT_ORDER } from '../knowledge/meals';
import { addDays } from '../dates';
import type { DailyCheckIn, Measurement } from '../types';

const base = { date: '2027-02-10', targetKcal: 2200, proteinTarget: 155, runDay: false, dinnerOut: false, week1Ramp: false, programWeek: 5 };

describe('meal knowledge', () => {
  it('eggetarian default day lands near the PRD 2,200 kcal using food-database values', () => {
    const total = SLOT_ORDER.reduce((a, s) => a + FOODS[MODE_MEALS.eggetarian[s]].kcal, 0) + OIL_BUFFER_KCAL;
    expect(Math.abs(total - 2200)).toBeLessThan(90);
  });
  it('veg mode never contains eggs; whole-food mode never contains whey', () => {
    for (const s of SLOT_ORDER) {
      expect(FOODS[MODE_MEALS.veg[s]].egg).toBeFalsy();
      expect(FOODS[MODE_MEALS.wholeFood[s]].whey).toBeFalsy();
    }
  });
});

describe('daily meal plan', () => {
  it('hits target with no adjustment on a normal eggetarian day', () => {
    const p = buildDayMeals({ ...base, mode: 'eggetarian' });
    expect(Math.abs(p.plannedKcal - 2200)).toBeLessThan(90);
    expect(p.adjustment).toBeNull();
    expect(p.meals).toHaveLength(6);
  });
  it('run day adds the +250 kcal carb add-on', () => {
    const p = buildDayMeals({ ...base, mode: 'eggetarian', runDay: true, targetKcal: 2450 });
    expect(p.addon?.kcal).toBeGreaterThan(200);
    expect(p.plannedKcal).toBe(buildDayMeals({ ...base, mode: 'eggetarian' }).plannedKcal + p.addon!.kcal);
  });
  it('suggests roti adjustments when the engine target differs', () => {
    const p = buildDayMeals({ ...base, mode: 'eggetarian', targetKcal: buildDayMeals({ ...base, mode: 'eggetarian' }).plannedKcal - 240 });
    expect(p.adjustment?.kcal).toBe(-240);
    expect(p.adjustment?.text).toMatch(/2 fewer roti/);
  });
  it('dinner out trims lunch by 250 kcal and swaps dinner', () => {
    const p = buildDayMeals({ ...base, mode: 'eggetarian', dinnerOut: true });
    const lunch = p.meals.find((m) => m.slot === 'lunch')!;
    expect(lunch.kcal).toBe(FOODS.lunch_paneer.kcal - 250);
    expect(p.meals.find((m) => m.slot === 'dinner')!.item.id).toBe('dinner_out');
  });
  it('veg mode filters egg swap options and ignores an egg choice', () => {
    const p = buildDayMeals({ ...base, mode: 'veg', choices: { breakfast: 'egg_bhurji_roti' } });
    const b = p.meals.find((m) => m.slot === 'breakfast')!;
    expect(b.item.egg).toBeFalsy();
    expect(b.options.every((o) => !o.egg)).toBe(true);
  });
  it('week 1 protein ramp lowers the protein target to 120 g', () => {
    expect(buildDayMeals({ ...base, mode: 'eggetarian', week1Ramp: true, programWeek: 1 }).proteinTarget).toBe(120);
    expect(buildDayMeals({ ...base, mode: 'eggetarian', week1Ramp: true, programWeek: 2 }).proteinTarget).toBe(155);
  });
});

describe('intake estimate', () => {
  const plan = buildDayMeals({ ...base, mode: 'eggetarian' });
  const all = (status: MealLog['status']): MealLog[] => plan.meals.map((m) => ({ date: base.date, slot: m.slot, itemId: m.item.id, status }));
  it('all as planned = planned kcal', () => {
    const e = estimateIntake(all('planned'), plan);
    expect(e.kcal).toBe(plan.plannedKcal);
    expect(e.complete).toBe(true);
    expect(e.adherence).toBe(1);
  });
  it('partial counts 50%, skipped 0, extras add', () => {
    const logs = all('planned');
    logs[3] = { ...logs[3], status: 'partial' };
    logs[5] = { ...logs[5], status: 'skipped' };
    logs.push({ date: base.date, slot: 'extra', itemId: 'x_samosa', status: 'planned' });
    const e = estimateIntake(logs, plan);
    expect(e.kcal).toBe(Math.round(plan.plannedKcal - plan.meals[3].kcal / 2 - plan.meals[5].kcal + FOODS.x_samosa.kcal));
    expect(e.adherence).toBeCloseTo(4 / 6);
  });
  it('swapped meal uses the swap item values', () => {
    const logs = all('planned');
    logs[2] = { ...logs[2], itemId: 'paneer_bhurji_roti' };
    expect(estimateIntake(logs, plan).kcal).toBe(plan.plannedKcal - plan.meals[2].kcal + FOODS.paneer_bhurji_roti.kcal);
  });
  it('minimum mode daily answer', () => {
    expect(intakeFromDailyAnswer('yes', plan)?.kcal).toBe(plan.plannedKcal);
    expect(intakeFromDailyAnswer('no', plan)).toBeNull();
  });
});

describe('nutrition review', () => {
  const start = '2027-01-04';
  const profile = defaultProfile(start);
  const today = addDays(start, 60);
  const lift = (rate: number) => Array.from({ length: 8 }, (_, i) => ({ date: addDays(today, -28 + i * 4), e1rm: 60 * (1 + (rate / 100) * ((i * 4) / 7)) }));
  const mk = (kgPerDay: number, adherence: number): DailyCheckIn[] =>
    Array.from({ length: 61 }, (_, i) => ({ date: addDays(start, i), weightKg: 92 + kgPerDay * i, mealAdherence: adherence }));
  const waist = (cmPerWeek: number): Measurement[] => [0, 14, 28].map((d) => ({ date: addDays(today, -28 + d), waistCm: 100 + (cmPerWeek * d) / 7 }));

  it('waits for baseline + 2 weeks', () => {
    const r = nutritionReview({ profile, checkIns: [], measurements: [], liftPoints: [], today: addDays(start, 20) });
    expect(r.ready).toBe(false);
  });
  it('stall with good adherence -> −150 kcal', () => {
    const r = nutritionReview({ profile, checkIns: mk(0, 0.9), measurements: waist(0), liftPoints: [lift(0)], today });
    expect(r.ruleId).toBe('nutrition.stall');
    expect(r.kcalChange).toBe(-150);
  });
  it('stall with low adherence -> no change', () => {
    const r = nutritionReview({ profile, checkIns: mk(0, 0.6), measurements: waist(0), liftPoints: [lift(0)], today });
    expect(r.ruleId).toBe('nutrition.lowAdherenceStall');
    expect(r.kcalChange).toBe(0);
  });
  it('too-fast loss with falling strength -> +150 kcal', () => {
    const r = nutritionReview({ profile, checkIns: mk(-0.2, 0.9), measurements: waist(-0.5), liftPoints: [lift(-1)], today });
    expect(r.kcalChange).toBe(150);
  });
  it('recomp on track -> keep', () => {
    const r = nutritionReview({ profile, checkIns: mk(-0.065, 0.9), measurements: waist(-0.3), liftPoints: [lift(1)], today });
    expect(r.signal?.action).toBe('keep');
  });
  it('adherence needs 4+ days of data', () => {
    expect(mealAdherence([{ date: today, mealAdherence: 1 }], today)).toBeNull();
  });
});
