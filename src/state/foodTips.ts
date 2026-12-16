import { FOOD_DB, unitOf, type Food } from '@/engine';

/** Evening protein top-up: what to add to close the gap. */
export function proteinTopUp(gap: number, mode: string): { food: Food; amount: number; unit: string; protein: number; label: string } | null {
  if (gap < 5) return null;
  if (gap >= 22 && mode !== 'wholeFood') {
    const w = FOOD_DB.whey;
    const n = gap >= 40 ? 1.5 : 1;
    return { food: w, amount: n, unit: 'scoop', protein: Math.round((w.per100.p * unitOf(w, 'scoop').grams * n) / 100), label: n === 1 ? '1 scoop whey' : '1.5 scoops whey' };
  }
  const y = FOOD_DB.greek_yogurt;
  const g = Math.min(300, Math.max(100, Math.round(((gap / y.per100.p) * 100) / 50) * 50));
  return { food: y, amount: g, unit: 'g', protein: Math.round((y.per100.p * g) / 100), label: `${g} g curd` };
}
