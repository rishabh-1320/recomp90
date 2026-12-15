/** Eating out (story F9): best picks per cuisine, things to go easy on, and meal-size estimates. */

export interface Cuisine {
  id: string;
  label: string;
  best: string[];
  easy: string[];
  tip: string;
}

export const CUISINES: Cuisine[] = [
  {
    id: 'north',
    label: 'North Indian',
    best: ['paneer_tikka', 'soya_chaap', 'tandoori_roti', 'dal_tadka', 'raita', 'salad'],
    easy: ['butter_naan', 'paneer_butter_masala', 'dal_makhani', 'lassi_sweet'],
    tip: 'Start with a tikka. Tandoori roti over naan. Ask for less butter in the dal.',
  },
  {
    id: 'south',
    label: 'South Indian',
    best: ['idli', 'dosa_plain', 'sambar', 'curd'],
    easy: ['masala_dosa', 'vada_pav'],
    tip: 'Idli or plain dosa with extra sambar. Coconut chutney is mostly fat: one spoon.',
  },
  {
    id: 'chinese',
    label: 'Chinese / momos',
    best: ['momos_veg', 'tofu'],
    easy: ['chowmein'],
    tip: 'Steamed over fried. Pick a dry chilli paneer or tofu over gravy dishes.',
  },
  {
    id: 'fast',
    label: 'Fast food',
    best: ['burger_veg', 'pizza', 'cola'],
    easy: ['chips', 'samosa'],
    tip: 'One main, no fries. Zero-sugar drink. Two pizza slices, not four.',
  },
  {
    id: 'biryani',
    label: 'Biryani',
    best: ['egg_biryani', 'veg_biryani', 'raita', 'salad'],
    easy: ['chicken_biryani'],
    tip: 'Half plate biryani with raita and salad. Add eggs for protein.',
  },
  {
    id: 'street',
    label: 'Street food',
    best: ['pav_bhaji', 'vada_pav', 'sprouts'],
    easy: ['kachori', 'samosa', 'pakora'],
    tip: 'Pick one item. Sprouts chaat is the best protein option.',
  },
];

/** Meal-size estimates when you don't know what was in it. */
export const OUT_SIZES = [
  { id: 'light', label: 'Light', kcal: 550, range: '450–650', protein: 20 },
  { id: 'normal', label: 'Normal', kcal: 850, range: '700–1,000', protein: 28 },
  { id: 'heavy', label: 'Heavy', kcal: 1250, range: '1,000–1,500', protein: 35 },
] as const;
