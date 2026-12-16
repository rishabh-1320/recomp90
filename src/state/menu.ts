import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { addDays, allowedInMode, diffDays, foodsInGroup, FOOD_DB, FOODS, gramsOf, MEAL_PARTS, MODE_MEALS, type DayMealPlan, type DietMode, type ISODate, type MealSlot, type Profile } from '@/engine';
import { getDayNutrition, today } from '@/data/repo';
import { useEngine, type EngineState } from './engine';
import { planFor } from './foodDay';

/** Slots the weekly menu rotates. Snacks and shakes stay fixed so protein stays steady. */
export const ROTATED: MealSlot[] = ['breakfast', 'lunch', 'dinner'];

/** Rotating default meal for a day: changes day to day, Shuffle moves it on. */
export function rotatedChoices(profile: Profile, mode: DietMode, date: ISODate): Partial<Record<MealSlot, string>> {
  const idx = diffDays(date, profile.programStart);
  const seed = profile.menuSeed ?? 0;
  const out: Partial<Record<MealSlot, string>> = {};
  ROTATED.forEach((slot, k) => {
    const def = FOODS[MODE_MEALS[mode][slot]];
    const opts = foodsInGroup(def.group ?? slot).filter((f) => allowedInMode(f, mode));
    if (!opts.length) return;
    const start = Math.max(0, opts.findIndex((o) => o.id === def.id));
    const i = (((start + idx + seed * (k + 1)) % opts.length) + opts.length) % opts.length;
    out[slot] = opts[i].id;
  });
  return out;
}

export interface MenuDay {
  date: ISODate;
  kind: 'gym' | 'run' | 'rest';
  plan: DayMealPlan;
}

export async function loadMenu(db: SQLiteDatabase, engine: Pick<EngineState, 'input' | 'output'>, from: ISODate, days = 7): Promise<MenuDay[]> {
  const out: MenuDay[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    const built = planFor(engine, date, await getDayNutrition(db, date));
    if (built) out.push({ date, kind: built.dayKind, plan: built.plan });
  }
  return out;
}

// ---------- grocery list ----------

export type Aisle = 'Dairy' | 'Grains' | 'Veg' | 'Eggs' | 'Protein' | 'Fruit' | 'Other';
export const AISLES: Aisle[] = ['Dairy', 'Grains', 'Veg', 'Eggs', 'Protein', 'Fruit', 'Other'];

/** How a cooked part turns into what you buy. grams → raw grams (or pieces when `piece` is set). */
const SHOP: Record<string, { name: string; aisle: Aisle; raw?: number; piece?: number; skip?: boolean }> = {
  roti: { name: 'Whole wheat atta', aisle: 'Grains', raw: 0.72 },
  rice_cooked: { name: 'Rice', aisle: 'Grains', raw: 0.36 },
  poha: { name: 'Poha', aisle: 'Grains', raw: 0.33 },
  bread_brown: { name: 'Brown bread', aisle: 'Grains', piece: 27 },
  dal_toor: { name: 'Toor dal', aisle: 'Grains', raw: 0.3 },
  moong_chilla: { name: 'Moong dal', aisle: 'Grains', raw: 0.45 },
  egg_bhurji: { name: 'Eggs', aisle: 'Eggs', piece: 55 },
  egg_white_bhurji: { name: 'Eggs', aisle: 'Eggs', piece: 33 },
  egg_white: { name: 'Eggs', aisle: 'Eggs', piece: 33 },
  egg_boiled: { name: 'Eggs', aisle: 'Eggs', piece: 50 },
  paneer_lowfat: { name: 'Paneer', aisle: 'Dairy' },
  greek_yogurt: { name: 'Greek curd', aisle: 'Dairy' },
  curd: { name: 'Curd', aisle: 'Dairy' },
  tofu: { name: 'Tofu', aisle: 'Protein' },
  soya_chunks: { name: 'Soya chunks', aisle: 'Protein' },
  soya_nuts: { name: 'Roasted soya nuts', aisle: 'Protein' },
  roasted_chana: { name: 'Roasted chana', aisle: 'Protein' },
  whey: { name: 'Whey protein', aisle: 'Protein', piece: 32 },
  sabzi_mixed: { name: 'Mixed vegetables', aisle: 'Veg', raw: 0.9 },
  salad: { name: 'Salad veg (cucumber, tomato, onion)', aisle: 'Veg' },
  cucumber: { name: 'Cucumber', aisle: 'Veg', piece: 200 },
  banana: { name: 'Bananas', aisle: 'Fruit', piece: 118 },
  apple: { name: 'Apples', aisle: 'Fruit', piece: 180 },
  guava: { name: 'Guavas', aisle: 'Fruit', piece: 200 },
  dates: { name: 'Dates', aisle: 'Fruit' },
  honey: { name: 'Honey', aisle: 'Other', skip: true },
  oil: { name: 'Cooking oil', aisle: 'Other', skip: true },
  black_coffee: { name: 'Coffee', aisle: 'Other', skip: true },
};

export interface GroceryItem {
  name: string;
  aisle: Aisle;
  qty: string;
  meals: number;
}

const roundG = (g: number) => (g >= 1000 ? `${(Math.round(g / 100) / 10).toString()} kg` : `${Math.max(50, Math.round(g / 50) * 50)} g`);

export function groceryList(days: MenuDay[]): GroceryItem[] {
  const acc = new Map<string, { aisle: Aisle; grams: number; pieces: number; meals: number; byPiece: boolean }>();
  for (const d of days)
    for (const m of d.plan.meals) {
      for (const part of MEAL_PARTS[m.item.id] ?? []) {
        const food = FOOD_DB[part.foodId];
        const s = SHOP[part.foodId];
        if (!food || !s || s.skip) continue;
        const g = gramsOf(food, part.amount, part.unit);
        const cur = acc.get(s.name) ?? { aisle: s.aisle, grams: 0, pieces: 0, meals: 0, byPiece: !!s.piece };
        if (s.piece) cur.pieces += g / s.piece;
        else cur.grams += g * (s.raw ?? 1);
        cur.meals += 1;
        acc.set(s.name, cur);
      }
    }
  return [...acc.entries()]
    .map(([name, v]) => ({
      name,
      aisle: v.aisle,
      meals: v.meals,
      qty: v.byPiece ? (name === 'Whey protein' ? `${Math.ceil(v.pieces)} scoops` : name === 'Brown bread' ? `${Math.ceil(v.pieces)} slices` : String(Math.ceil(v.pieces))) : roundG(v.grams),
    }))
    .sort((a, b) => AISLES.indexOf(a.aisle) - AISLES.indexOf(b.aisle) || b.meals - a.meals);
}

// ---------- meal prep ----------

export interface PrepTask {
  title: string;
  sub: string;
  minutes: number;
}

/** Batch tasks for the coming days (fridge-safe: 4 days for cooked food, 7 for boiled eggs). */
export function prepPlan(days: MenuDay[]): { tasks: PrepTask[]; covered: number; total: number } {
  const near = days.slice(0, 4);
  const count = (ds: MenuDay[], foodId: string, slots?: MealSlot[]) => {
    let meals = 0;
    let grams = 0;
    let amount = 0;
    for (const d of ds)
      for (const m of d.plan.meals) {
        if (slots && !slots.includes(m.slot)) continue;
        const parts = (MEAL_PARTS[m.item.id] ?? []).filter((p) => p.foodId === foodId);
        if (!parts.length) continue;
        meals++;
        for (const p of parts) {
          grams += gramsOf(FOOD_DB[p.foodId], p.amount, p.unit);
          amount += p.amount;
        }
      }
    return { meals, grams, amount };
  };
  const tasks: PrepTask[] = [];
  const eggs = count(days, 'egg_boiled');
  if (eggs.amount) tasks.push({ title: `Boil ${Math.ceil(eggs.amount)} eggs`, sub: `${eggs.meals} meals · fridge 7 days`, minutes: 15 });
  const dal = count(near, 'dal_toor');
  if (dal.meals) tasks.push({ title: `Cook ${roundG(dal.grams)} dal`, sub: `${dal.meals} meals · fridge 4 days`, minutes: 30 });
  const soya = count(near, 'soya_chunks');
  if (soya.meals) tasks.push({ title: `Soak and boil ${roundG(soya.grams)} soya chunks`, sub: `${soya.meals} meals · fridge 4 days`, minutes: 15 });
  const paneer = count(near, 'paneer_lowfat');
  if (paneer.meals) tasks.push({ title: 'Cube and marinate paneer', sub: `${paneer.meals} meals · ${roundG(paneer.grams)} paneer`, minutes: 10 });
  const sabzi = count(near, 'sabzi_mixed');
  if (sabzi.meals) tasks.push({ title: 'Cook a big pot of sabzi', sub: `${sabzi.meals} meals · fridge 4 days`, minutes: 25 });
  const salad = count(near, 'salad');
  if (salad.meals) tasks.push({ title: 'Chop salad veg', sub: `${salad.meals} boxes`, minutes: 15 });

  const prepped = new Set(['egg_boiled', 'dal_toor', 'soya_chunks', 'paneer_lowfat', 'sabzi_mixed', 'salad']);
  let covered = 0;
  let total = 0;
  for (const d of near)
    for (const m of d.plan.meals) {
      if (m.slot !== 'breakfast' && m.slot !== 'lunch' && m.slot !== 'dinner') continue;
      total++;
      if ((MEAL_PARTS[m.item.id] ?? []).some((p) => prepped.has(p.foodId))) covered++;
    }
  return { tasks, covered, total };
}

// ---------- hook ----------


/** The next 7 days of meals, starting today. */
export function useMenu() {
  const db = useSQLiteContext();
  const engine = useEngine();
  const [days, setDays] = useState<MenuDay[] | null>(null);
  const { input, output } = engine;
  useFocusEffect(
    useCallback(() => {
      if (!input || !output) return;
      loadMenu(db, { input, output }, today()).then(setDays);
    }, [db, input, output]),
  );
  return { db, engine, days };
}
