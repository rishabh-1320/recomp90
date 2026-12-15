import { describe, expect, it } from 'vitest';
import { buildDayMeals, FOOD_DB, searchFoods } from '@/engine';
import { applySwaps, makeEntry, planEntries, recipeToFood, sameAsPlan, sumEntries, swapEntry } from '../food';

const plan = buildDayMeals({ date: '2026-12-15', mode: 'eggetarian', targetKcal: 2200, proteinTarget: 150, runDay: false, dinnerOut: false, week1Ramp: false, programWeek: 3 });

describe('food logging', () => {
  it('plan entries add up to the planned meal', () => {
    for (const m of plan.meals) {
      const es = planEntries('2026-12-15', m);
      if (!es.length || es[0].unit === 'serving') continue;
      expect(Math.abs(sumEntries(es).kcal - m.kcal)).toBeLessThan(30);
      expect(sameAsPlan(es, planEntries('2026-12-15', m))).toBe(true);
    }
  });
  it('swap keeps calories close', () => {
    const e = makeEntry('2026-12-15', 'lunch', FOOD_DB.roti, 2, 'roti');
    const s = swapEntry(e, FOOD_DB.rice_cooked);
    expect(s.foodId).toBe('rice_cooked');
    expect(Math.abs(s.kcal - e.kcal)).toBeLessThan(25);
    expect(applySwaps([e], { roti: 'rice_cooked' })[0].foodId).toBe('rice_cooked');
  });
  it('edited amounts are not "as planned"', () => {
    const m = plan.meals.find((x) => x.slot === 'lunch')!;
    const es = planEntries('2026-12-15', m);
    const edited = es.map((e, i) => (i === 0 ? makeEntry(e.date, e.slot, FOOD_DB[e.foodId], e.amount + 1, e.unit) : e));
    expect(sameAsPlan(edited, es)).toBe(false);
  });
  it('recipe per serving', () => {
    const f = recipeToFood({ id: 'r1', name: 'Rajma chawal', ingredients: [{ foodId: 'rajma', amount: 2, unit: 'katori' }, { foodId: 'rice_cooked', amount: 300, unit: 'g' }], makes: 2, unitLabel: 'Plate' });
    const total = makeEntry('d', 'lunch', FOOD_DB.rajma, 2, 'katori').kcal + makeEntry('d', 'lunch', FOOD_DB.rice_cooked, 300, 'g').kcal;
    expect(Math.abs(makeEntry('d', 'lunch', f, 1, 'serving').kcal - total / 2)).toBeLessThan(3);
  });
  it('search finds Hindi names', () => {
    expect(searchFoods('anda')[0].id).toMatch(/egg/);
    expect(searchFoods('dal').length).toBeGreaterThan(3);
  });
});
