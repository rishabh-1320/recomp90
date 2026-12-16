/**
 * Indian home-cooked "bolt-on" meal system (PRD section 8).
 * Values per item are the PRD's estimates (kcal, protein g). Carbs/fat are rough splits
 * used only for display; the engine works on kcal and protein.
 */

import { FOOD_DB, gramsOf, macrosFor } from './foodDb';

export type MealSlot = 'preGym' | 'postGym' | 'breakfast' | 'lunch' | 'snack' | 'dinner';
export type DietMode = 'eggetarian' | 'veg' | 'wholeFood' | 'eatingOut';

export interface FoodItem {
  id: string;
  name: string;
  kcal: number;
  protein: number;
  /** Swap group id; items in the same group are 1-tap swappable. */
  group?: string;
  veg: boolean;
  egg?: boolean;
  whey?: boolean;
  paneer?: boolean;
}

export const SLOT_INFO: Record<MealSlot, { label: string; time: string }> = {
  preGym: { label: 'Pre-gym snack', time: '7:15 AM' },
  postGym: { label: 'Protein shake', time: '9:00 AM' },
  breakfast: { label: 'Breakfast', time: '9:45 AM' },
  lunch: { label: 'Lunch', time: '1:30 PM' },
  snack: { label: 'Snack', time: '5:00 PM' },
  dinner: { label: 'Dinner', time: '8:30 PM' },
};

export const SLOT_ORDER: MealSlot[] = ['preGym', 'postGym', 'breakfast', 'lunch', 'snack', 'dinner'];

const items: FoodItem[] = [
  // Pre-gym (PRD 8.3)
  { id: 'banana_coffee', name: '1 banana + black coffee', kcal: 95, protein: 1, group: 'preGym', veg: true },
  { id: 'dates_coffee', name: '3–4 dates + black coffee', kcal: 100, protein: 1, group: 'preGym', veg: true },
  { id: 'toast_honey', name: '2 slices toast + 1 tsp honey', kcal: 170, protein: 5, group: 'preGym', veg: true },
  { id: 'apple_tea', name: '1 apple + black tea', kcal: 90, protein: 0, group: 'preGym', veg: true },
  // Post-gym
  { id: 'whey_creatine', name: '1 scoop whey + 5 g creatine in water', kcal: 125, protein: 24, group: 'postGym', veg: true, whey: true },
  { id: 'creatine_water', name: '5 g creatine in water', kcal: 0, protein: 0, group: 'postGym', veg: true },
  // Breakfast protein (~34–37 g)
  { id: 'egg_bhurji_roti', name: '2 eggs + 4 whites bhurji + 2 rotis', kcal: 465, protein: 34, group: 'breakfast', veg: false, egg: true },
  { id: 'egg_bhurji_6w_roti', name: '2 eggs + 6 whites bhurji + 2 rotis', kcal: 500, protein: 41, group: 'breakfast', veg: false, egg: true },
  { id: 'paneer_bhurji_roti', name: '150 g low-fat paneer bhurji + 2 rotis', kcal: 510, protein: 37, group: 'breakfast', veg: true, paneer: true },
  { id: 'tofu_bhurji_yogurt', name: '150 g tofu bhurji + 100 g Greek yogurt + 2 rotis', kcal: 480, protein: 35, group: 'breakfast', veg: true },
  { id: 'soya_whites', name: '50 g soya chunks + 2 egg whites + 2 rotis', kcal: 470, protein: 36, group: 'breakfast', veg: false, egg: true },
  { id: 'moong_chilla', name: 'Moong dal chilla (100 g dry) + 100 g paneer', kcal: 520, protein: 38, group: 'breakfast', veg: true, paneer: true },
  // Lunch
  { id: 'lunch_paneer', name: 'Dal + sabzi + 1 roti + 100 g low-fat paneer + salad', kcal: 635, protein: 36, group: 'lunch', veg: true, paneer: true },
  { id: 'lunch_soya', name: 'Dal + sabzi + 1 roti + 40 g soya chunks + salad', kcal: 650, protein: 37, group: 'lunch', veg: true },
  { id: 'lunch_tofu', name: 'Dal + sabzi + 1 roti + 150 g tofu + salad', kcal: 640, protein: 35, group: 'lunch', veg: true },
  { id: 'lunch_curd', name: 'Dal + sabzi + 1 roti + 200 g Greek yogurt + salad', kcal: 630, protein: 37, group: 'lunch', veg: true },
  { id: 'lunch_eggs', name: 'Dal + sabzi + 1 roti + 6 whites + 1 egg + salad', kcal: 620, protein: 38, group: 'lunch', veg: false, egg: true },
  // Snack (~25–34 g)
  { id: 'whey_chana', name: '1 scoop whey + 30 g roasted chana', kcal: 235, protein: 30, group: 'snack', veg: true, whey: true },
  { id: 'whey_yogurt_fruit', name: '1 scoop whey in 100 g Greek yogurt + apple/guava', kcal: 290, protein: 34, group: 'snack', veg: true, whey: true },
  { id: 'skyr_fruit', name: '200 g Skyr / Greek yogurt + fruit', kcal: 250, protein: 22, group: 'snack', veg: true },
  { id: 'soya_nuts_egg', name: '40 g roasted soya nuts + 1 boiled egg', kcal: 250, protein: 22, group: 'snack', veg: false, egg: true },
  { id: 'paneer_cucumber', name: '100 g grilled paneer + cucumber', kcal: 210, protein: 20, group: 'snack', veg: true, paneer: true },
  { id: 'paneer_tikka_snack', name: '150 g low-fat paneer tikka', kcal: 270, protein: 30, group: 'snack', veg: true, paneer: true },
  // Dinner
  { id: 'dinner_soya_curd', name: 'Sabzi + 150 g rice + 40 g soya chunks + 150 g curd', kcal: 565, protein: 32, group: 'dinner', veg: true },
  { id: 'dinner_tofu_curd', name: 'Sabzi + 150 g rice + 100 g tofu + 100 g curd', kcal: 495, protein: 25, group: 'dinner', veg: true },
  { id: 'dinner_paneer', name: 'Sabzi + 150 g rice + 100 g low-fat paneer', kcal: 540, protein: 28, group: 'dinner', veg: true, paneer: true },
  { id: 'dinner_eggs', name: 'Sabzi + 150 g rice + 4 whites + 1 egg bhurji', kcal: 500, protein: 26, group: 'dinner', veg: false, egg: true },
  { id: 'dinner_out', name: 'Dinner out (see restaurant picks)', kcal: 750, protein: 30, veg: true },
];

/** Run-day +250 kcal clean-carb add-ons (PRD 8.1). */
export const RUN_CARB_ADDONS: FoodItem[] = [
  { id: 'addon_roti', name: '+1 roti + 1 banana around the run', kcal: 250, protein: 5, veg: true },
  { id: 'addon_poha', name: '+1 bowl oats or poha', kcal: 250, protein: 7, veg: true },
  { id: 'addon_toast', name: '+3 slices toast + 2 tsp honey', kcal: 250, protein: 6, veg: true },
];

/** Quick-add list for off-plan food (design doc: Indian food quick-add). */
export const EXTRAS: FoodItem[] = [
  { id: 'x_roti', name: '1 roti', kcal: 120, protein: 3, veg: true },
  { id: 'x_rice', name: '1 katori rice', kcal: 200, protein: 4, veg: true },
  { id: 'x_samosa', name: '1 samosa', kcal: 260, protein: 4, veg: true },
  { id: 'x_chai', name: '1 cup chai with sugar', kcal: 90, protein: 2, veg: true },
  { id: 'x_biscuits', name: '4 biscuits', kcal: 180, protein: 2, veg: true },
  { id: 'x_sweet', name: '1 mithai piece', kcal: 200, protein: 3, veg: true },
  { id: 'x_paratha', name: '1 aloo paratha', kcal: 300, protein: 6, veg: true },
  { id: 'x_namkeen', name: '1 handful namkeen', kcal: 160, protein: 3, veg: true },
  { id: 'x_beer', name: '1 beer (330 ml)', kcal: 150, protein: 1, veg: true },
  { id: 'x_fruit', name: '1 fruit', kcal: 80, protein: 1, veg: true },
  { id: 'x_pizza', name: '2 slices pizza', kcal: 550, protein: 22, veg: true },
  { id: 'x_biryani', name: '1 plate biryani', kcal: 700, protein: 20, veg: true },
];

export const FOODS: Record<string, FoodItem> = Object.fromEntries([...items, ...RUN_CARB_ADDONS, ...EXTRAS].map((i) => [i.id, i]));

/**
 * Plan numbers come from the food database where a meal is broken into items, so what
 * the plan says and what "ate as planned" logs always match.
 */
function syncFromParts() {
  for (const [id, parts] of Object.entries(MEAL_PARTS)) {
    const item = FOODS[id];
    if (!item || !parts.length) continue;
    let kcal = 0;
    let protein = 0;
    for (const p of parts) {
      const f = FOOD_DB[p.foodId];
      const m = macrosFor(f, gramsOf(f, p.amount, p.unit));
      kcal += m.kcal;
      protein += m.protein;
    }
    item.kcal = Math.round(kcal / 5) * 5;
    item.protein = Math.round(protein);
  }
}

export function foodsInGroup(group: string): FoodItem[] {
  return items.filter((i) => i.group === group);
}

/** Default meal per slot for each diet mode (PRD 8.2). */
export const MODE_MEALS: Record<DietMode, Record<MealSlot, string>> = {
  eggetarian: {
    preGym: 'banana_coffee',
    postGym: 'whey_creatine',
    breakfast: 'egg_bhurji_roti',
    lunch: 'lunch_paneer',
    snack: 'whey_chana',
    dinner: 'dinner_soya_curd',
  },
  veg: {
    preGym: 'banana_coffee',
    postGym: 'whey_creatine',
    breakfast: 'paneer_bhurji_roti',
    lunch: 'lunch_soya',
    snack: 'whey_yogurt_fruit',
    dinner: 'dinner_tofu_curd',
  },
  wholeFood: {
    preGym: 'banana_coffee',
    postGym: 'creatine_water',
    breakfast: 'egg_bhurji_6w_roti',
    lunch: 'lunch_paneer',
    snack: 'paneer_tikka_snack',
    dinner: 'dinner_soya_curd',
  },
  eatingOut: {
    preGym: 'banana_coffee',
    postGym: 'whey_creatine',
    breakfast: 'egg_bhurji_roti',
    lunch: 'lunch_paneer',
    snack: 'whey_chana',
    dinner: 'dinner_out',
  },
};

export const DIET_MODE_LABEL: Record<DietMode, string> = {
  eggetarian: 'Eggetarian',
  veg: 'Strictly veg',
  wholeFood: 'Whole foods (no whey)',
  eatingOut: 'Eating out',
};

export const RESTAURANT_PICKS = [
  'Tandoori paneer tikka',
  'Egg bhurji or boiled eggs',
  'Grilled soya chaap without malai gravy',
  'Dal tadka with less butter',
  'Tandoori roti instead of butter naan',
  'Diet or zero-sugar drinks instead of sweet mocktails',
];

export const PANEER_GUARDRAIL = 'Use low-fat paneer or firm tofu. Full-fat paneer adds about 100 kcal of fat per 100 g.';

/** What each planned meal holds, item by item, for the meal screen (stories F4, F6, F7). */
export interface MealPart {
  foodId: string;
  amount: number;
  unit: string;
}

const P = (foodId: string, amount: number, unit: string): MealPart => ({ foodId, amount, unit });

export const MEAL_PARTS: Record<string, MealPart[]> = {
  banana_coffee: [P('banana', 1, 'piece'), P('black_coffee', 1, 'cup')],
  dates_coffee: [P('dates', 4, 'piece'), P('black_coffee', 1, 'cup')],
  toast_honey: [P('bread_brown', 2, 'slice'), P('honey', 1, 'tsp')],
  apple_tea: [P('apple', 1, 'piece'), P('black_coffee', 1, 'cup')],
  whey_creatine: [P('whey', 1, 'scoop')],
  creatine_water: [],
  egg_bhurji_roti: [P('egg_bhurji', 2, 'egg'), P('egg_white_bhurji', 4, 'white'), P('roti', 2, 'roti')],
  egg_bhurji_6w_roti: [P('egg_bhurji', 2, 'egg'), P('egg_white_bhurji', 6, 'white'), P('roti', 2, 'roti')],
  paneer_bhurji_roti: [P('paneer_lowfat', 150, 'g'), P('oil', 1, 'tsp'), P('roti', 2, 'roti')],
  tofu_bhurji_yogurt: [P('tofu', 150, 'g'), P('greek_yogurt', 100, 'g'), P('roti', 2, 'roti')],
  soya_whites: [P('soya_chunks', 50, 'g'), P('egg_white', 2, 'white'), P('roti', 2, 'roti')],
  moong_chilla: [P('moong_chilla', 2, 'piece'), P('paneer_lowfat', 100, 'g')],
  lunch_paneer: [P('dal_toor', 1, 'katori'), P('sabzi_mixed', 1, 'katori'), P('roti', 1, 'roti'), P('paneer_lowfat', 100, 'g'), P('salad', 1, 'katori')],
  lunch_soya: [P('dal_toor', 1, 'katori'), P('sabzi_mixed', 1, 'katori'), P('roti', 1, 'roti'), P('soya_chunks', 40, 'g'), P('salad', 1, 'katori')],
  lunch_tofu: [P('dal_toor', 1, 'katori'), P('sabzi_mixed', 1, 'katori'), P('roti', 1, 'roti'), P('tofu', 150, 'g'), P('salad', 1, 'katori')],
  lunch_curd: [P('dal_toor', 1, 'katori'), P('sabzi_mixed', 1, 'katori'), P('roti', 1, 'roti'), P('greek_yogurt', 200, 'g'), P('salad', 1, 'katori')],
  lunch_eggs: [P('dal_toor', 1, 'katori'), P('sabzi_mixed', 1, 'katori'), P('roti', 1, 'roti'), P('egg_white', 6, 'white'), P('egg_boiled', 1, 'piece'), P('salad', 1, 'katori')],
  whey_chana: [P('whey', 1, 'scoop'), P('roasted_chana', 1, 'handful')],
  whey_yogurt_fruit: [P('whey', 1, 'scoop'), P('greek_yogurt', 100, 'g'), P('guava', 1, 'piece')],
  skyr_fruit: [P('greek_yogurt', 200, 'g'), P('apple', 1, 'piece')],
  soya_nuts_egg: [P('soya_nuts', 40, 'g'), P('egg_boiled', 1, 'piece')],
  paneer_cucumber: [P('paneer_lowfat', 100, 'g'), P('cucumber', 1, 'piece')],
  paneer_tikka_snack: [P('paneer_lowfat', 150, 'g'), P('oil', 1, 'tsp')],
  dinner_soya_curd: [P('sabzi_mixed', 1, 'katori'), P('rice_cooked', 150, 'g'), P('soya_chunks', 40, 'g'), P('curd', 150, 'g')],
  dinner_tofu_curd: [P('sabzi_mixed', 1, 'katori'), P('rice_cooked', 150, 'g'), P('tofu', 100, 'g'), P('curd', 100, 'g')],
  dinner_paneer: [P('sabzi_mixed', 1, 'katori'), P('rice_cooked', 150, 'g'), P('paneer_lowfat', 100, 'g')],
  dinner_eggs: [P('sabzi_mixed', 1, 'katori'), P('rice_cooked', 150, 'g'), P('egg_white_bhurji', 4, 'white'), P('egg_bhurji', 1, 'egg')],
  dinner_out: [],
  addon_roti: [P('roti', 1, 'roti'), P('banana', 1, 'piece')],
  addon_poha: [P('poha', 1, 'katori')],
  addon_toast: [P('bread_brown', 3, 'slice'), P('honey', 2, 'tsp')],
};

syncFromParts();

/** What each meal is for (story F1). */
export const SLOT_ROLE: Record<MealSlot, string> = {
  preGym: 'Quick energy to train',
  postGym: 'Muscle repair after the gym',
  breakfast: 'Protein and slow carbs',
  lunch: 'Biggest meal: fibre and protein',
  snack: 'Protein top-up',
  dinner: 'Protein, light carbs',
};
