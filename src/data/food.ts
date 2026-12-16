import type { SQLiteDatabase } from 'expo-sqlite';
import {
  FOOD_DB,
  FOODS,
  MEAL_PARTS,
  gramsOf,
  macrosFor,
  type Food,
  type FoodUnit,
  type ISODate,
  type Macros,
  type MealSlot,
  type MealStatus,
  type PlannedMeal,
} from '@/engine';

/**
 * Item-level food logging (design v4). Each logged food is a row in food_entries; each meal
 * slot also keeps one meal_logs row with exact totals, so the review engine keeps working.
 */

export type EntryKind = 'plan' | 'add' | 'estimate';
export type Slot = MealSlot | 'extra';

export interface FoodEntry {
  id?: number;
  date: ISODate;
  slot: Slot;
  foodId: string;
  name: string;
  amount: number;
  unit: string;
  grams: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fibre: number;
  kind: EntryKind;
}

interface EntryRow {
  id: number;
  date: string;
  slot: string;
  food_id: string;
  name: string;
  amount: number;
  unit: string;
  grams: number;
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fibre: number;
  kind: string;
}

const fromRow = (r: EntryRow): FoodEntry => ({
  id: r.id,
  date: r.date,
  slot: r.slot as Slot,
  foodId: r.food_id,
  name: r.name,
  amount: r.amount,
  unit: r.unit,
  grams: r.grams,
  kcal: r.kcal,
  protein: r.protein,
  carbs: r.carbs,
  fat: r.fat,
  fibre: r.fibre,
  kind: r.kind as EntryKind,
});

// ---------- recipes (My meals) ----------

export interface Recipe {
  id: string;
  name: string;
  ingredients: { foodId: string; amount: number; unit: string }[];
  makes: number;
  unitLabel: string;
  /** Single food: values per serving typed in by hand (no ingredients). */
  custom?: { kcal: number; protein: number; carbs: number; fat: number; grams: number };
}

let recipeCache: Record<string, Food> = {};

/** A recipe becomes a normal Food: per-100 g from its ingredients, unit = one serving. */
export function recipeToFood(r: Recipe, lookup: (id: string) => Food | undefined = (id) => FOOD_DB[id]): Food {
  let grams = 0;
  const t: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0, fibre: 0 };
  if (r.custom) {
    const c = r.custom;
    const g = Math.max(1, c.grams);
    const k = 100 / g;
    return {
      id: r.id,
      name: r.name,
      cat: 'mine',
      diet: 'veg',
      role: 'dish',
      per100: { kcal: c.kcal * k, p: c.protein * k, c: c.carbs * k, f: c.fat * k, fib: 0 },
      units: [{ id: 'serving', label: r.unitLabel || 'Serving', grams: g }, { id: 'g', label: 'Grams', grams: 1 }],
      amount: 1,
    };
  }
  for (const i of r.ingredients) {
    const f = lookup(i.foodId);
    if (!f) continue;
    const g = gramsOf(f, i.amount, i.unit);
    const m = macrosFor(f, g);
    grams += g;
    t.kcal += m.kcal;
    t.protein += m.protein;
    t.carbs += m.carbs;
    t.fat += m.fat;
    t.fibre += m.fibre;
  }
  const k = grams > 0 ? 100 / grams : 0;
  const serving: FoodUnit = { id: 'serving', label: r.unitLabel || 'Serving', grams: grams / Math.max(1, r.makes) };
  return {
    id: r.id,
    name: r.name,
    cat: 'mine',
    diet: r.ingredients.some((i) => lookup(i.foodId)?.diet === 'nonveg') ? 'nonveg' : r.ingredients.some((i) => lookup(i.foodId)?.diet === 'egg') ? 'egg' : 'veg',
    role: 'dish',
    per100: { kcal: t.kcal * k, p: t.protein * k, c: t.carbs * k, f: t.fat * k, fib: t.fibre * k },
    units: [serving, { id: 'g', label: 'Grams', grams: 1 }],
    amount: 1,
  };
}

export async function loadRecipes(db: SQLiteDatabase): Promise<Food[]> {
  const rows = await db.getAllAsync<{ data: string }>('SELECT data FROM recipes ORDER BY created_at DESC');
  const foods = rows.map((r) => recipeToFood(JSON.parse(r.data) as Recipe));
  recipeCache = Object.fromEntries(foods.map((f) => [f.id, f]));
  return foods;
}

export async function saveRecipe(db: SQLiteDatabase, r: Recipe): Promise<void> {
  await db.runAsync('INSERT OR REPLACE INTO recipes (id, name, data, created_at) VALUES (?, ?, ?, ?)', r.id, r.name, JSON.stringify(r), new Date().toISOString());
  await loadRecipes(db);
}

export async function deleteRecipe(db: SQLiteDatabase, id: string): Promise<void> {
  await db.runAsync('DELETE FROM recipes WHERE id = ?', id);
  await loadRecipes(db);
}

export function findFood(id: string): Food | undefined {
  return FOOD_DB[id] ?? recipeCache[id];
}

// ---------- entries ----------

export function makeEntry(date: ISODate, slot: Slot, food: Food, amount: number, unit: string, kind: EntryKind = 'add'): FoodEntry {
  const grams = gramsOf(food, amount, unit);
  const m = macrosFor(food, grams);
  return { date, slot, foodId: food.id, name: food.name, amount, unit, grams, kcal: m.kcal, protein: m.protein, carbs: m.carbs, fat: m.fat, fibre: m.fibre, kind };
}

/** The plan's items for a meal, as editable entries (unlogged). */
export function planEntries(date: ISODate, meal: PlannedMeal): FoodEntry[] {
  const parts = MEAL_PARTS[meal.item.id] ?? [];
  if (!parts.length) {
    const it = FOODS[meal.item.id];
    return [
      {
        date,
        slot: meal.slot,
        foodId: meal.item.id,
        name: it?.name ?? meal.item.name,
        amount: 1,
        unit: 'serving',
        grams: 0,
        kcal: meal.kcal,
        protein: meal.protein,
        carbs: 0,
        fat: 0,
        fibre: 0,
        kind: 'plan',
      },
    ];
  }
  // Scale when the planner trimmed the meal (e.g. lunch before a dinner out).
  const base = parts.reduce((a, p) => a + macrosFor(FOOD_DB[p.foodId], gramsOf(FOOD_DB[p.foodId], p.amount, p.unit)).kcal, 0);
  const scale = base > 0 && Math.abs(meal.kcal - base) > 40 ? meal.kcal / base : 1;
  return parts.map((p) => {
    const f = FOOD_DB[p.foodId];
    const amount = scale === 1 ? p.amount : Math.max(0.5, Math.round(p.amount * scale * 2) / 2);
    return makeEntry(date, meal.slot, f, amount, p.unit, 'plan');
  });
}

export function sumEntries(es: Pick<FoodEntry, 'kcal' | 'protein' | 'carbs' | 'fat' | 'fibre'>[]): Macros {
  return es.reduce(
    (a, e) => ({ kcal: a.kcal + e.kcal, protein: a.protein + e.protein, carbs: a.carbs + e.carbs, fat: a.fat + e.fat, fibre: a.fibre + e.fibre }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0, fibre: 0 },
  );
}

export async function getEntries(db: SQLiteDatabase, date: ISODate): Promise<FoodEntry[]> {
  return (await db.getAllAsync<EntryRow>('SELECT * FROM food_entries WHERE date = ? ORDER BY id', date)).map(fromRow);
}

async function insertEntry(db: SQLiteDatabase, e: FoodEntry): Promise<void> {
  await db.runAsync(
    `INSERT INTO food_entries (date, slot, food_id, name, amount, unit, grams, kcal, protein, carbs, fat, fibre, kind, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    e.date, e.slot, e.foodId, e.name, e.amount, e.unit, e.grams, e.kcal, e.protein, e.carbs, e.fat, e.fibre, e.kind, new Date().toISOString(),
  );
}

/** Keep meal_logs (used by adherence and the review) in step with the slot's items. */
async function syncMealLog(db: SQLiteDatabase, date: ISODate, slot: Slot, status: MealStatus | null, itemId: string | null): Promise<void> {
  if (slot === 'extra') {
    await db.runAsync("DELETE FROM meal_logs WHERE date = ? AND slot = 'extra' AND exact = 1", date);
    const es = (await getEntries(db, date)).filter((e) => e.slot === 'extra');
    if (es.length) {
      const t = sumEntries(es);
      await db.runAsync("INSERT INTO meal_logs (date, slot, item_id, status, kcal, protein, exact) VALUES (?, 'extra', NULL, 'planned', ?, ?, 1)", date, t.kcal, t.protein);
    }
    return;
  }
  await db.runAsync('DELETE FROM meal_logs WHERE date = ? AND slot = ?', date, slot);
  if (!status) return;
  const es = (await getEntries(db, date)).filter((e) => e.slot === slot);
  const t = sumEntries(es);
  await db.runAsync('INSERT INTO meal_logs (date, slot, item_id, status, kcal, protein, exact) VALUES (?, ?, ?, ?, ?, ?, 1)', date, slot, itemId, status, t.kcal, t.protein);
}

/**
 * Log a meal: replace the slot's items. Status: 'planned' when it matches the plan,
 * 'partial' when changed or eaten less, 'skipped' with no items.
 */
export async function logMeal(db: SQLiteDatabase, date: ISODate, slot: MealSlot, entries: FoodEntry[], status: MealStatus, planItemId: string | null): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM food_entries WHERE date = ? AND slot = ?', date, slot);
    if (status !== 'skipped') for (const e of entries) await insertEntry(db, { ...e, date, slot });
    await syncMealLog(db, date, slot, status, planItemId);
  });
}

export async function clearMeal(db: SQLiteDatabase, date: ISODate, slot: MealSlot): Promise<void> {
  await db.runAsync('DELETE FROM food_entries WHERE date = ? AND slot = ?', date, slot);
  await syncMealLog(db, date, slot, null, null);
}

/** Add foods to a meal without replacing what is there (Add food flow). */
export async function addToMeal(db: SQLiteDatabase, date: ISODate, slot: Slot, entries: FoodEntry[], planItemId: string | null): Promise<void> {
  await db.withTransactionAsync(async () => {
    for (const e of entries) await insertEntry(db, { ...e, date, slot });
    if (slot === 'extra') await syncMealLog(db, date, slot, 'planned', null);
    else {
      const prev = await db.getFirstAsync<{ status: MealStatus }>('SELECT status FROM meal_logs WHERE date = ? AND slot = ?', date, slot);
      // A planned meal with extra food is "changed"; a meal logged only through Add is its own meal.
      const status: MealStatus = prev?.status === 'planned' ? 'partial' : prev?.status === 'skipped' ? 'partial' : 'partial';
      await syncMealLog(db, date, slot, status, planItemId);
    }
  });
}

export async function deleteEntry(db: SQLiteDatabase, e: FoodEntry): Promise<void> {
  if (e.id == null) return;
  await db.runAsync('DELETE FROM food_entries WHERE id = ?', e.id);
  const left = (await getEntries(db, e.date)).filter((x) => x.slot === e.slot);
  if (e.slot === 'extra') await syncMealLog(db, e.date, 'extra', 'planned', null);
  else await syncMealLog(db, e.date, e.slot, left.length ? 'partial' : null, null);
}

/** Recent and frequent foods for the Add flow (story F5). */
export async function recentFoods(db: SQLiteDatabase, limit = 12): Promise<{ id: string; amount: number; unit: string }[]> {
  return db.getAllAsync<{ id: string; amount: number; unit: string }>(
    `SELECT food_id AS id, amount, unit FROM food_entries WHERE kind = 'add' AND id IN (SELECT MAX(id) FROM food_entries WHERE kind = 'add' GROUP BY food_id) ORDER BY id DESC LIMIT ?`,
    limit,
  );
}

export async function frequentFoods(db: SQLiteDatabase, limit = 12): Promise<string[]> {
  const rows = await db.getAllAsync<{ id: string }>(`SELECT food_id AS id FROM food_entries WHERE kind = 'add' GROUP BY food_id ORDER BY COUNT(*) DESC LIMIT ?`, limit);
  return rows.map((r) => r.id);
}

/** Per-day totals for food history (story F14). */
export async function dayTotals(db: SQLiteDatabase, from: ISODate, to: ISODate): Promise<Record<ISODate, { kcal: number; protein: number; fibre: number; meals: number }>> {
  const rows = await db.getAllAsync<{ date: string; kcal: number; protein: number; fibre: number; meals: number }>(
    `SELECT date, SUM(kcal) AS kcal, SUM(protein) AS protein, SUM(fibre) AS fibre, COUNT(DISTINCT slot) AS meals FROM food_entries WHERE date BETWEEN ? AND ? GROUP BY date`,
    from,
    to,
  );
  return Object.fromEntries(rows.map((r) => [r.date, { kcal: Math.round(r.kcal), protein: Math.round(r.protein), fibre: Math.round(r.fibre), meals: r.meals }]));
}

// ---------- swaps ("Always" choice, story F6) ----------

export type SwapPrefs = Record<string, string>;

export async function getSwapPrefs(db: SQLiteDatabase): Promise<SwapPrefs> {
  const r = await db.getFirstAsync<{ value: string }>("SELECT value FROM kv WHERE key = 'foodSwaps'");
  return r ? (JSON.parse(r.value) as SwapPrefs) : {};
}

export async function setSwapPref(db: SQLiteDatabase, from: string, to: string | null): Promise<void> {
  const p = await getSwapPrefs(db);
  if (to) p[from] = to;
  else delete p[from];
  await db.runAsync("INSERT OR REPLACE INTO kv (key, value) VALUES ('foodSwaps', ?)", JSON.stringify(p));
}

/** Same calories, new food, in the new food's default unit. */
export function swapEntry(e: FoodEntry, to: Food): FoodEntry {
  // Prefer a household unit; fall back to grams when rounding would drift more than ~8%.
  const target = e.kcal > 0 && to.per100.kcal > 0 ? (e.kcal / to.per100.kcal) * 100 : to.amount * to.units[0].grams;
  let best: FoodEntry | null = null;
  for (const unit of to.units) {
    const step = unit.id === 'g' || unit.id === 'ml' ? 10 : 0.5;
    const amount = Math.max(step, Math.round(target / unit.grams / step) * step);
    const cand = { ...makeEntry(e.date, e.slot, to, amount, unit.id, e.kind), id: e.id };
    if (!best) best = cand;
    if (e.kcal <= 0 || Math.abs(cand.kcal - e.kcal) <= e.kcal * 0.08) return cand;
    if (Math.abs(cand.kcal - e.kcal) < Math.abs(best.kcal - e.kcal)) best = cand;
  }
  return best!;
}

export function applySwaps(es: FoodEntry[], prefs: SwapPrefs): FoodEntry[] {
  return es.map((e) => {
    const to = prefs[e.foodId] ? findFood(prefs[e.foodId]) : undefined;
    return to ? swapEntry(e, to) : e;
  });
}

/** True when the draft is the plan as-is (counts as "on plan"). */
export function sameAsPlan(draft: FoodEntry[], plan: FoodEntry[]): boolean {
  if (draft.length !== plan.length) return false;
  return draft.every((d, i) => d.foodId === plan[i].foodId && d.amount === plan[i].amount && d.unit === plan[i].unit);
}
