/**
 * Food database for logging (design v4, stories F3, F5, F6, F7).
 * Nutrition is per 100 g (or 100 ml for drinks), from IFCT 2017 / USDA-style averages for
 * Indian home cooking with normal oil. Portions use the units people actually say:
 * katori, roti, piece, slice, scoop, glass, plate. Values are estimates; the 2-week review
 * corrects for drift, so ±10% per food is fine.
 */

export type FoodCategory = 'home' | 'restaurant' | 'packaged' | 'basic' | 'mine';
/** veg = no egg/meat; egg = contains egg; nonveg = meat/fish; whey marks protein powder. */
export type FoodDiet = 'veg' | 'egg' | 'nonveg';
/** Role in a meal, used for "swap for similar". */
export type FoodRole = 'fastCarb' | 'grain' | 'protein' | 'dal' | 'veg' | 'dairy' | 'fruit' | 'fat' | 'snack' | 'drink' | 'sweet' | 'dish';

export interface FoodUnit {
  id: string;
  label: string;
  grams: number;
}

export interface Food {
  id: string;
  name: string;
  cat: FoodCategory;
  diet: FoodDiet;
  role: FoodRole;
  /** kcal, protein, carbs, fat, fibre per 100 g. */
  per100: { kcal: number; p: number; c: number; f: number; fib: number };
  units: FoodUnit[];
  /** Default portion: amount of units[0]. */
  amount: number;
  whey?: boolean;
  aliases?: string[];
  /** Potassium mg per 100 g, shown when swapping pre-gym carbs. */
  k?: number;
}

const G: FoodUnit = { id: 'g', label: 'Grams', grams: 1 };
const ML: FoodUnit = { id: 'ml', label: 'ml', grams: 1 };
const u = (id: string, label: string, grams: number): FoodUnit => ({ id, label, grams });
const KATORI = (g = 150) => u('katori', 'Katori (bowl)', g);
const PIECE = (g: number) => u('piece', 'Pieces', g);
const PLATE = (g: number) => u('plate', 'Plate', g);
const TBSP = (g = 15) => u('tbsp', 'Tablespoon', g);
const TSP = (g = 5) => u('tsp', 'Teaspoon', g);
const GLASS = (g = 250) => u('glass', 'Glass (250 ml)', g);
const CUP = (g = 150) => u('cup', 'Cup', g);
const SLICE = (g: number) => u('slice', 'Slices', g);
const SCOOP = (g = 32) => u('scoop', 'Scoop', g);
const HANDFUL = (g = 30) => u('handful', 'Handful', g);

type Row = [id: string, name: string, cat: FoodCategory, diet: FoodDiet, role: FoodRole, n: [number, number, number, number, number], units: FoodUnit[], amount: number, extra?: Partial<Food>];

const ROWS: Row[] = [
  // ---- Eggs ----
  ['egg_boiled', 'Boiled egg', 'basic', 'egg', 'protein', [155, 12.6, 1.1, 10.6, 0], [PIECE(50), G], 2, { aliases: ['anda', 'egg'] }],
  ['egg_white', 'Egg white', 'basic', 'egg', 'protein', [52, 10.9, 0.7, 0.2, 0], [u('white', 'Whites', 33), G], 4, { aliases: ['egg whites'] }],
  ['egg_bhurji', 'Egg bhurji', 'home', 'egg', 'protein', [170, 11.5, 2.5, 12.5, 0.5], [u('egg', 'Eggs used', 55), KATORI(120), G], 2, { aliases: ['scrambled egg', 'anda bhurji'] }],
  ['egg_omelette', 'Masala omelette', 'home', 'egg', 'protein', [185, 11.5, 2.5, 14.5, 0.4], [u('egg', 'Eggs used', 60), G], 2, { aliases: ['omelet'] }],
  ['egg_curry', 'Egg curry', 'home', 'egg', 'dish', [140, 8, 5, 9.5, 1], [KATORI(150), G], 1],
  ['egg_white_bhurji', 'Egg white bhurji', 'home', 'egg', 'protein', [68, 10, 2, 2, 0.3], [u('white', 'Whites used', 33), G], 4],
  // ---- Dairy ----
  ['paneer_full', 'Paneer, full-fat', 'basic', 'veg', 'protein', [265, 18.3, 3.6, 20.8, 0], [G, u('cube', 'Cubes', 15)], 100, { aliases: ['cottage cheese'] }],
  ['paneer_lowfat', 'Paneer, low-fat', 'packaged', 'veg', 'protein', [180, 20, 4, 9, 0], [G, u('cube', 'Cubes', 15)], 100],
  ['paneer_bhurji', 'Paneer bhurji', 'home', 'veg', 'protein', [230, 15, 5, 17, 0.6], [KATORI(120), G], 1],
  ['paneer_tikka', 'Paneer tikka', 'restaurant', 'veg', 'protein', [240, 14, 6, 18, 0.8], [PIECE(30), PLATE(240), u('halfplate', 'Half plate', 120), G], 6],
  ['palak_paneer', 'Palak paneer', 'home', 'veg', 'dish', [150, 7, 6, 11, 2], [KATORI(150), G], 1],
  ['paneer_butter_masala', 'Paneer butter masala', 'restaurant', 'veg', 'dish', [230, 8, 9, 18, 1.2], [KATORI(150), PLATE(250), G], 1],
  ['curd', 'Curd (dahi), toned milk', 'basic', 'veg', 'dairy', [60, 3.1, 4.7, 3.1, 0], [KATORI(150), G], 1, { aliases: ['dahi', 'yogurt'] }],
  ['greek_yogurt', 'Greek yogurt / hung curd', 'packaged', 'veg', 'dairy', [73, 10, 4, 1.9, 0], [G, CUP(150)], 200, { aliases: ['skyr', 'hung curd', 'greek curd'] }],
  ['milk_toned', 'Milk, toned', 'basic', 'veg', 'dairy', [58, 3.1, 4.7, 3, 0], [GLASS(250), ML], 1, { aliases: ['doodh'] }],
  ['raita', 'Raita', 'home', 'veg', 'dairy', [60, 2.8, 5, 3, 0.5], [KATORI(120), G], 1],
  ['chaas', 'Buttermilk (chaas)', 'home', 'veg', 'drink', [20, 1.2, 2, 0.8, 0], [GLASS(250), ML], 1, { aliases: ['buttermilk', 'mattha'] }],
  ['lassi_sweet', 'Sweet lassi', 'restaurant', 'veg', 'drink', [100, 3, 16, 2.8, 0], [GLASS(250), ML], 1],
  ['cheese_slice', 'Cheese slice', 'packaged', 'veg', 'fat', [300, 18, 5, 23, 0], [SLICE(20), G], 1],
  // ---- Protein powders / soy ----
  ['whey', 'Whey protein', 'packaged', 'veg', 'protein', [390, 75, 8, 5, 0], [SCOOP(32), G], 1, { whey: true, aliases: ['protein shake', 'shake'] }],
  ['soya_chunks', 'Soya chunks (dry weight)', 'basic', 'veg', 'protein', [345, 52, 33, 0.5, 13], [G, KATORI(50)], 40, { aliases: ['nutrela', 'soy chunks'] }],
  ['soya_curry', 'Soya chunks curry', 'home', 'veg', 'dish', [130, 11, 9, 5.5, 3], [KATORI(150), G], 1],
  ['tofu', 'Tofu, firm', 'packaged', 'veg', 'protein', [145, 15.5, 3, 8.5, 2], [G, u('cube', 'Cubes', 15)], 150],
  ['tofu_bhurji', 'Tofu bhurji', 'home', 'veg', 'protein', [150, 13, 4, 9.5, 1.5], [KATORI(120), G], 1],
  ['soya_nuts', 'Roasted soya nuts', 'packaged', 'veg', 'snack', [450, 40, 30, 20, 9], [HANDFUL(30), G], 1],
  ['soya_chaap', 'Soya chaap, tandoori', 'restaurant', 'veg', 'protein', [210, 16, 14, 10, 4], [PIECE(50), PLATE(250), G], 4],
  // ---- Dal / legumes ----
  ['dal_toor', 'Toor dal (cooked)', 'home', 'veg', 'dal', [110, 6.5, 15, 2.8, 3], [KATORI(150), G], 1, { aliases: ['arhar dal', 'dal', 'daal'] }],
  ['dal_moong', 'Moong dal (cooked)', 'home', 'veg', 'dal', [105, 6.5, 14, 2.5, 2.5], [KATORI(150), G], 1],
  ['dal_masoor', 'Masoor dal (cooked)', 'home', 'veg', 'dal', [115, 7, 15, 3, 3.5], [KATORI(150), G], 1],
  ['dal_tadka', 'Dal tadka', 'restaurant', 'veg', 'dal', [140, 6, 15, 6, 3], [KATORI(150), PLATE(250), G], 1],
  ['dal_makhani', 'Dal makhani', 'restaurant', 'veg', 'dal', [180, 6.5, 16, 10, 4], [KATORI(150), PLATE(250), G], 1],
  ['rajma', 'Rajma curry', 'home', 'veg', 'dal', [140, 7, 18, 4.5, 5.5], [KATORI(150), G], 1, { aliases: ['kidney beans'] }],
  ['rajma_boiled', 'Rajma, boiled', 'basic', 'veg', 'dal', [127, 8.7, 22.8, 0.5, 6.4], [G, KATORI(150)], 200],
  ['chole', 'Chole (chana masala)', 'home', 'veg', 'dal', [160, 7.5, 20, 6, 6], [KATORI(150), G], 1, { aliases: ['chickpea curry', 'chana'] }],
  ['sambar', 'Sambar', 'home', 'veg', 'dal', [70, 3.2, 9, 2.4, 2.5], [KATORI(150), G], 1],
  ['roasted_chana', 'Roasted chana', 'packaged', 'veg', 'snack', [370, 20, 58, 5, 17], [HANDFUL(30), G], 1, { aliases: ['bhuna chana'] }],
  ['sprouts', 'Moong sprouts salad', 'home', 'veg', 'dal', [60, 4.5, 9, 0.5, 2], [KATORI(100), G], 1],
  ['moong_chilla', 'Moong dal chilla', 'home', 'veg', 'protein', [190, 10, 24, 6, 4], [PIECE(80), G], 2],
  ['besan_chilla', 'Besan chilla', 'home', 'veg', 'grain', [210, 9, 24, 9, 4], [PIECE(80), G], 2],
  // ---- Grains / breads ----
  ['roti', 'Roti / chapati', 'home', 'veg', 'grain', [300, 9, 50, 7, 7], [u('roti', 'Rotis', 40), G], 2, { aliases: ['chapati', 'phulka'] }],
  ['roti_ghee', 'Roti with ghee', 'home', 'veg', 'grain', [340, 8.5, 48, 12, 6.5], [u('roti', 'Rotis', 45), G], 2],
  ['paratha_plain', 'Plain paratha', 'home', 'veg', 'grain', [320, 7, 45, 12.5, 5], [PIECE(80), G], 1],
  ['aloo_paratha', 'Aloo paratha', 'home', 'veg', 'grain', [250, 5.5, 34, 10, 3.5], [PIECE(120), G], 1],
  ['tandoori_roti', 'Tandoori roti', 'restaurant', 'veg', 'grain', [280, 9, 55, 2.5, 6], [PIECE(55), G], 2],
  ['butter_naan', 'Butter naan', 'restaurant', 'veg', 'grain', [320, 8.5, 50, 9.5, 2], [PIECE(90), G], 1],
  ['rice_cooked', 'Rice, cooked', 'basic', 'veg', 'grain', [130, 2.7, 28, 0.3, 0.4], [KATORI(150), G], 1, { aliases: ['chawal', 'white rice'] }],
  ['rice_brown', 'Brown rice, cooked', 'basic', 'veg', 'grain', [112, 2.6, 23, 0.9, 1.8], [KATORI(150), G], 1],
  ['jeera_rice', 'Jeera rice', 'restaurant', 'veg', 'grain', [170, 3, 28, 5, 0.6], [KATORI(150), PLATE(250), G], 1],
  ['veg_biryani', 'Veg biryani', 'restaurant', 'veg', 'dish', [170, 4, 25, 6, 1.5], [PLATE(350), KATORI(150), G], 1],
  ['egg_biryani', 'Egg biryani', 'restaurant', 'egg', 'dish', [180, 6.5, 23, 7, 1], [PLATE(350), G], 1],
  ['chicken_biryani', 'Chicken biryani', 'restaurant', 'nonveg', 'dish', [190, 9.5, 21, 7.5, 1], [PLATE(350), G], 1],
  ['khichdi', 'Khichdi', 'home', 'veg', 'dish', [120, 4.5, 20, 2.5, 2], [KATORI(200), G], 1],
  ['poha', 'Poha', 'home', 'veg', 'grain', [160, 3, 27, 4.5, 1.5], [KATORI(150), PLATE(200), G], 1],
  ['upma', 'Upma', 'home', 'veg', 'grain', [150, 3.5, 22, 5.5, 1.8], [KATORI(150), G], 1],
  ['idli', 'Idli', 'home', 'veg', 'grain', [140, 4.5, 29, 0.6, 1.2], [PIECE(40), G], 3],
  ['dosa_plain', 'Plain dosa', 'restaurant', 'veg', 'grain', [170, 4, 28, 4.5, 1.2], [PIECE(100), G], 1],
  ['masala_dosa', 'Masala dosa', 'restaurant', 'veg', 'dish', [190, 4, 28, 7, 2], [PIECE(180), G], 1],
  ['oats_cooked', 'Oats (dry weight)', 'basic', 'veg', 'grain', [380, 13, 66, 7, 10], [G, KATORI(40)], 40, { aliases: ['oatmeal', 'porridge'] }],
  ['bread_brown', 'Brown bread', 'packaged', 'veg', 'grain', [250, 9, 45, 3.5, 6], [SLICE(27), G], 2, { aliases: ['toast'] }],
  ['bread_white', 'White bread', 'packaged', 'veg', 'grain', [265, 8, 50, 3.2, 2.5], [SLICE(25), G], 2],
  ['cornflakes', 'Cornflakes', 'packaged', 'veg', 'grain', [380, 7, 84, 0.9, 3], [KATORI(30), G], 1],
  ['muesli', 'Muesli, no added sugar', 'packaged', 'veg', 'grain', [370, 10, 66, 6, 8], [KATORI(45), G], 1],
  // ---- Vegetables ----
  ['sabzi_mixed', 'Mixed veg sabzi', 'home', 'veg', 'veg', [95, 2.5, 9, 5.5, 3], [KATORI(150), G], 1, { aliases: ['sabji', 'vegetable'] }],
  ['bhindi', 'Bhindi sabzi', 'home', 'veg', 'veg', [110, 2.5, 9, 7, 3.5], [KATORI(120), G], 1, { aliases: ['okra'] }],
  ['aloo_gobi', 'Aloo gobi', 'home', 'veg', 'veg', [110, 2.5, 13, 5.5, 2.8], [KATORI(150), G], 1],
  ['baingan', 'Baingan bharta', 'home', 'veg', 'veg', [95, 2, 8, 6, 3.5], [KATORI(150), G], 1],
  ['palak', 'Palak sabzi', 'home', 'veg', 'veg', [80, 3, 5, 5.5, 2.5], [KATORI(150), G], 1],
  ['salad', 'Green salad (cucumber, tomato, onion)', 'home', 'veg', 'veg', [22, 1, 4.2, 0.2, 1.4], [KATORI(150), G], 1],
  ['tomato_cucumber', 'Tomato and cucumber', 'basic', 'veg', 'veg', [18, 0.8, 3.6, 0.2, 1.1], [KATORI(150), G], 1],
  ['cucumber', 'Cucumber', 'basic', 'veg', 'veg', [15, 0.7, 3.6, 0.1, 0.5], [PIECE(200), G], 1],
  ['aloo_sabzi', 'Aloo sabzi', 'home', 'veg', 'veg', [130, 2, 17, 6, 2], [KATORI(150), G], 1],
  // ---- Fruit ----
  ['banana', 'Banana', 'basic', 'veg', 'fastCarb', [89, 1.1, 23, 0.3, 2.6], [PIECE(118), G], 1, { k: 358, aliases: ['kela'] }],
  ['dates', 'Dates', 'basic', 'veg', 'fastCarb', [282, 2.5, 75, 0.4, 8], [PIECE(8), G], 4, { k: 656, aliases: ['khajur'] }],
  ['apple', 'Apple', 'basic', 'veg', 'fruit', [52, 0.3, 14, 0.2, 2.4], [PIECE(180), G], 1, { k: 107 }],
  ['guava', 'Guava', 'basic', 'veg', 'fruit', [68, 2.6, 14, 1, 5.4], [PIECE(200), G], 1, { k: 417, aliases: ['amrood'] }],
  ['orange', 'Orange', 'basic', 'veg', 'fruit', [47, 0.9, 12, 0.1, 2.4], [PIECE(180), G], 1, { k: 181 }],
  ['papaya', 'Papaya', 'basic', 'veg', 'fruit', [43, 0.5, 11, 0.3, 1.7], [KATORI(150), G], 1, { k: 182 }],
  ['mango', 'Mango', 'basic', 'veg', 'fruit', [60, 0.8, 15, 0.4, 1.6], [PIECE(200), G], 1, { k: 168 }],
  ['coconut_water', 'Coconut water', 'basic', 'veg', 'fastCarb', [19, 0.7, 3.7, 0.2, 1.1], [GLASS(250), ML], 1, { k: 250, aliases: ['nariyal pani'] }],
  ['watermelon', 'Watermelon', 'basic', 'veg', 'fruit', [30, 0.6, 7.6, 0.2, 0.4], [KATORI(150), G], 2, { k: 112 }],
  // ---- Fats / nuts ----
  ['ghee', 'Ghee', 'basic', 'veg', 'fat', [900, 0, 0, 100, 0], [TSP(5), TBSP(14), G], 1],
  ['oil', 'Cooking oil', 'basic', 'veg', 'fat', [884, 0, 0, 100, 0], [TSP(5), TBSP(14), G], 1],
  ['peanut_butter', 'Peanut butter', 'packaged', 'veg', 'fat', [590, 25, 20, 50, 6], [TBSP(16), G], 1],
  ['almonds', 'Almonds', 'basic', 'veg', 'fat', [580, 21, 22, 50, 12], [PIECE(1.2), HANDFUL(25), G], 10, { aliases: ['badam'] }],
  ['peanuts', 'Peanuts, roasted', 'basic', 'veg', 'snack', [585, 24, 21, 50, 8], [HANDFUL(30), G], 1, { aliases: ['moongfali'] }],
  ['honey', 'Honey', 'basic', 'veg', 'sweet', [304, 0.3, 82, 0, 0], [TSP(7), G], 1],
  // ---- Snacks ----
  ['samosa', 'Samosa', 'restaurant', 'veg', 'snack', [262, 4.5, 30, 14, 2.5], [PIECE(100), G], 1],
  ['kachori', 'Kachori', 'restaurant', 'veg', 'snack', [400, 7, 40, 24, 3], [PIECE(70), G], 1],
  ['pakora', 'Pakora / bhajiya', 'restaurant', 'veg', 'snack', [300, 6, 28, 18, 3], [PIECE(25), PLATE(150), G], 4],
  ['dhokla', 'Dhokla', 'home', 'veg', 'snack', [160, 6, 24, 4.5, 2], [PIECE(40), G], 3],
  ['namkeen', 'Namkeen / bhujia', 'packaged', 'veg', 'snack', [540, 12, 45, 35, 5], [HANDFUL(30), G], 1],
  ['biscuits', 'Biscuits', 'packaged', 'veg', 'snack', [460, 7, 70, 17, 2], [PIECE(8), G], 4],
  ['marie', 'Marie biscuits', 'packaged', 'veg', 'snack', [440, 7.5, 76, 11, 2], [PIECE(6), G], 4],
  ['makhana', 'Roasted makhana', 'packaged', 'veg', 'snack', [370, 9.7, 77, 0.1, 14], [HANDFUL(15), G], 2, { aliases: ['fox nuts', 'lotus seeds'] }],
  ['protein_bar', 'Protein bar', 'packaged', 'veg', 'protein', [370, 30, 40, 12, 6], [PIECE(60), G], 1],
  ['chips', 'Potato chips', 'packaged', 'veg', 'snack', [540, 6, 53, 34, 4], [u('pack', 'Small pack', 50), G], 1],
  ['pav_bhaji', 'Pav bhaji', 'restaurant', 'veg', 'dish', [190, 4.5, 26, 8, 3], [PLATE(350), G], 1],
  ['vada_pav', 'Vada pav', 'restaurant', 'veg', 'snack', [290, 6, 40, 12, 3], [PIECE(140), G], 1],
  ['pizza', 'Pizza, cheese', 'restaurant', 'veg', 'dish', [265, 11, 33, 10, 2.3], [SLICE(105), G], 2],
  ['burger_veg', 'Veg burger', 'restaurant', 'veg', 'dish', [230, 6, 30, 10, 3], [PIECE(150), G], 1],
  ['momos_veg', 'Veg momos, steamed', 'restaurant', 'veg', 'dish', [180, 5, 28, 5, 2], [PIECE(30), PLATE(240), G], 8],
  ['chowmein', 'Veg chowmein', 'restaurant', 'veg', 'dish', [170, 4, 25, 6, 2], [PLATE(300), G], 1],
  // ---- Non-veg (restaurant mostly) ----
  ['tandoori_chicken', 'Tandoori chicken', 'restaurant', 'nonveg', 'protein', [160, 25, 3, 5.5, 0.3], [PIECE(80), u('halfplate', 'Half plate', 250), G], 4],
  ['chicken_curry', 'Chicken curry', 'restaurant', 'nonveg', 'dish', [150, 13, 5, 9, 1], [KATORI(150), PLATE(250), G], 1],
  ['chicken_breast', 'Chicken breast, cooked', 'basic', 'nonveg', 'protein', [165, 31, 0, 3.6, 0], [G], 150],
  ['fish_curry', 'Fish curry', 'home', 'nonveg', 'dish', [130, 13, 4, 7, 0.8], [KATORI(150), G], 1],
  // ---- Drinks / sweets ----
  ['chai', 'Chai with sugar', 'home', 'veg', 'drink', [60, 1.6, 9, 1.8, 0], [CUP(120), ML], 1, { aliases: ['tea'] }],
  ['black_coffee', 'Black coffee', 'basic', 'veg', 'drink', [2, 0.3, 0, 0, 0], [CUP(200), ML], 1, { aliases: ['coffee'] }],
  ['coffee_milk', 'Coffee with milk and sugar', 'home', 'veg', 'drink', [60, 2, 8.5, 2, 0], [CUP(150), ML], 1],
  ['cola', 'Cola / soft drink', 'packaged', 'veg', 'drink', [42, 0, 10.6, 0, 0], [u('can', 'Can (330 ml)', 330), ML], 1],
  ['beer', 'Beer', 'packaged', 'veg', 'drink', [43, 0.5, 3.6, 0, 0], [u('bottle', 'Bottle (330 ml)', 330), u('pint', 'Pint (500 ml)', 500), ML], 1],
  ['juice', 'Fruit juice', 'packaged', 'veg', 'drink', [45, 0.5, 11, 0.1, 0.2], [GLASS(250), ML], 1],
  ['gulab_jamun', 'Gulab jamun', 'restaurant', 'veg', 'sweet', [330, 5, 50, 13, 0.5], [PIECE(40), G], 1],
  ['mithai', 'Mithai (barfi/ladoo)', 'restaurant', 'veg', 'sweet', [420, 8, 55, 19, 1], [PIECE(40), G], 1, { aliases: ['sweet', 'laddu', 'barfi'] }],
  ['ice_cream', 'Ice cream', 'packaged', 'veg', 'sweet', [207, 3.5, 24, 11, 0.7], [u('scoopic', 'Scoop', 65), G], 1],
  ['dark_chocolate', 'Dark chocolate', 'packaged', 'veg', 'sweet', [550, 7, 45, 38, 10], [u('square', 'Squares', 8), G], 2],
];

export const FOOD_DB: Record<string, Food> = Object.fromEntries(
  ROWS.map(([id, name, cat, diet, role, n, units, amount, extra]) => [
    id,
    { id, name, cat, diet, role, per100: { kcal: n[0], p: n[1], c: n[2], f: n[3], fib: n[4] }, units, amount, ...extra },
  ]),
);

export const FOOD_LIST: Food[] = Object.values(FOOD_DB);

export interface Macros {
  kcal: number;
  protein: number;
  carbs: number;
  fat: number;
  fibre: number;
}

export function unitOf(food: Food, unitId: string): FoodUnit {
  return food.units.find((x) => x.id === unitId) ?? food.units[0];
}

export function gramsOf(food: Food, amount: number, unitId: string): number {
  return amount * unitOf(food, unitId).grams;
}

export function macrosFor(food: Food, grams: number): Macros {
  const k = grams / 100;
  return {
    kcal: Math.round(food.per100.kcal * k),
    protein: Math.round(food.per100.p * k * 10) / 10,
    carbs: Math.round(food.per100.c * k * 10) / 10,
    fat: Math.round(food.per100.f * k * 10) / 10,
    fibre: Math.round(food.per100.fib * k * 10) / 10,
  };
}

export function addMacros(a: Macros, b: Macros): Macros {
  return { kcal: a.kcal + b.kcal, protein: a.protein + b.protein, carbs: a.carbs + b.carbs, fat: a.fat + b.fat, fibre: a.fibre + b.fibre };
}

export const ZERO: Macros = { kcal: 0, protein: 0, carbs: 0, fat: 0, fibre: 0 };

/** Human portion text: "2 Rotis", "150 g", "1 Katori (bowl)". */
export function portionText(food: Food, amount: number, unitId: string): string {
  const unit = unitOf(food, unitId);
  const n = Number.isInteger(amount) ? String(amount) : amount.toFixed(1);
  if (unit.id === 'g') return `${n} g`;
  if (unit.id === 'ml') return `${n} ml`;
  let label = unit.label.toLowerCase();
  // "1 roti", "2 rotis"; "1 piece", "1 egg used".
  if (amount <= 1) label = label.replace(/^(cubes|eggs|pieces|rotis|slices|squares|whites)\b/, (w) => w.slice(0, -1));
  return `${n} ${label}`;
}

function norm(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** Search by name and alias; every word must match the start of a word. Best matches first. */
export function searchFoods(query: string, foods: Food[] = FOOD_LIST): Food[] {
  const q = norm(query);
  if (!q) return foods;
  const words = q.split(' ');
  const scored: { f: Food; s: number }[] = [];
  for (const f of foods) {
    const hay = norm([f.name, ...(f.aliases ?? [])].join(' '));
    const tokens = hay.split(' ');
    if (!words.every((w) => tokens.some((t) => t.startsWith(w)) || hay.includes(w))) continue;
    const name = norm(f.name);
    const s = name === q ? 0 : name.startsWith(q) ? 1 : tokens.some((t) => t.startsWith(words[0])) ? 2 : 3;
    scored.push({ f, s });
  }
  return scored.sort((a, b) => a.s - b.s || a.f.name.localeCompare(b.f.name)).map((x) => x.f);
}

export function allowedFood(food: Food, mode: 'eggetarian' | 'veg' | 'wholeFood' | 'eatingOut'): boolean {
  if (mode === 'veg' && food.diet !== 'veg') return false;
  if (mode === 'wholeFood' && food.whey) return false;
  return true;
}

/**
 * Swap for similar (story F6): same role, scaled to the same calories, ranked by how close
 * protein and carbs stay. Returns the suggested amount in the swap's default unit.
 */
export function similarFoods(food: Food, grams: number, limit = 5): { food: Food; amount: number; unitId: string; macros: Macros }[] {
  const target = macrosFor(food, grams);
  return FOOD_LIST.filter((f) => f.id !== food.id && f.role === food.role && f.diet !== 'nonveg' && f.per100.kcal > 0)
    .map((f) => {
      const unit = f.units[0];
      const g = target.kcal > 0 ? (target.kcal / f.per100.kcal) * 100 : f.amount * unit.grams;
      const step = unit.id === 'g' || unit.id === 'ml' ? 10 : 0.5;
      const amount = Math.max(step, Math.round(g / unit.grams / step) * step);
      const m = macrosFor(f, amount * unit.grams);
      const score = Math.abs(m.protein - target.protein) * 4 + Math.abs(m.carbs - target.carbs) + Math.abs(m.kcal - target.kcal) / 10;
      return { food: f, amount, unitId: unit.id, macros: m, score };
    })
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map(({ score: _s, ...rest }) => rest);
}
