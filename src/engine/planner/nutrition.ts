import type { ISODate } from '../types';
import {
  FOODS,
  MODE_MEALS,
  RUN_CARB_ADDONS,
  SLOT_ORDER,
  foodsInGroup,
  type DietMode,
  type FoodItem,
  type MealSlot,
} from '../knowledge/meals';

/**
 * Daily meal plan and plan-relative intake (PRD section 8, design doc "Food").
 * Food logging is plan-relative: each meal is "as planned / partial / skipped",
 * swaps use the swap item's values, extras are added on top.
 */

export const OIL_BUFFER_KCAL = 80;
export const DINNER_OUT_LUNCH_TRIM = 250;
export const ROTI_KCAL = 120;
export const WEEK1_PROTEIN_G = 120;

export interface PlannedMeal {
  slot: MealSlot;
  item: FoodItem;
  kcal: number;
  protein: number;
  options: FoodItem[];
  note?: string;
}

export interface DayMealPlan {
  date: ISODate;
  mode: DietMode;
  meals: PlannedMeal[];
  addon: FoodItem | null;
  plannedKcal: number;
  plannedProtein: number;
  targetKcal: number;
  proteinTarget: number;
  adjustment: { kcal: number; text: string } | null;
  notes: string[];
}

export function allowedInMode(item: FoodItem, mode: DietMode): boolean {
  if (mode === 'veg' && item.egg) return false;
  if (mode === 'wholeFood' && item.whey) return false;
  return true;
}

export function buildDayMeals(args: {
  date: ISODate;
  mode: DietMode;
  targetKcal: number;
  proteinTarget: number;
  runDay: boolean;
  dinnerOut: boolean;
  week1Ramp: boolean;
  programWeek: number;
  choices?: Partial<Record<MealSlot, string>>;
}): DayMealPlan {
  const { mode, runDay, week1Ramp, programWeek, choices } = args;
  const dinnerOut = args.dinnerOut || mode === 'eatingOut';
  const notes: string[] = [];
  const meals: PlannedMeal[] = SLOT_ORDER.map((slot) => {
    const defaultId = MODE_MEALS[mode][slot];
    const group = FOODS[defaultId].group ?? slot;
    const options = foodsInGroup(group).filter((f) => allowedInMode(f, mode));
    let itemId = choices?.[slot] ?? defaultId;
    if (slot === 'dinner' && dinnerOut) itemId = 'dinner_out';
    const item = FOODS[itemId] && allowedInMode(FOODS[itemId], mode) ? FOODS[itemId] : FOODS[defaultId];
    const m: PlannedMeal = { slot, item, kcal: item.kcal, protein: item.protein, options };
    if (slot === 'lunch' && dinnerOut) {
      m.kcal -= DINNER_OUT_LUNCH_TRIM;
      m.note = `Dinner out tonight: skip 1 roti and half the dal (−${DINNER_OUT_LUNCH_TRIM} kcal). Keep the protein.`;
    }
    return m;
  });

  const addon = runDay ? RUN_CARB_ADDONS[0] : null;
  if (runDay) notes.push('Run day: +250 kcal of clean carbs around the run.');
  if (dinnerOut) notes.push('Tomorrow: back to normal. No skipping meals or extra cardio.');

  const plannedKcal = meals.reduce((a, m) => a + m.kcal, 0) + OIL_BUFFER_KCAL + (addon?.kcal ?? 0);
  const plannedProtein = meals.reduce((a, m) => a + m.protein, 0) + (addon?.protein ?? 0);

  let proteinTarget = args.proteinTarget;
  if (week1Ramp && programWeek <= 1) {
    proteinTarget = WEEK1_PROTEIN_G;
    notes.push(`Week 1 protein ramp: ${WEEK1_PROTEIN_G} g today. Drop the desk-snack whey if digestion feels heavy.`);
  }

  const diff = args.targetKcal - plannedKcal;
  let adjustment: DayMealPlan['adjustment'] = null;
  if (!dinnerOut && Math.abs(diff) >= ROTI_KCAL * 0.75) {
    const n = Math.round(diff / ROTI_KCAL);
    if (n !== 0)
      adjustment = {
        kcal: n * ROTI_KCAL,
        text: n > 0 ? `Add ${n} roti (or ${n * 75} g rice) at lunch or dinner to reach ${args.targetKcal} kcal.` : `Have ${-n} fewer roti (or ${-n * 75} g less rice) to stay at ${args.targetKcal} kcal.`,
      };
  }
  if (plannedProtein < proteinTarget - 10) notes.push(`Planned protein is ${plannedProtein} g. Swap in a higher-protein option to reach ${proteinTarget} g.`);

  return { date: args.date, mode, meals, addon, plannedKcal, plannedProtein, targetKcal: args.targetKcal, proteinTarget, adjustment, notes };
}

export type MealStatus = 'planned' | 'partial' | 'skipped';

export interface MealLog {
  date: ISODate;
  slot: MealSlot | 'extra' | 'addon';
  itemId: string | null;
  status: MealStatus;
  /** For extras or custom entries. */
  kcal?: number;
  protein?: number;
  /** kcal/protein are the exact totals of logged items (no status factor). */
  exact?: boolean;
}

const FACTOR: Record<MealStatus, number> = { planned: 1, partial: 0.5, skipped: 0 };

export interface IntakeEstimate {
  kcal: number;
  protein: number;
  loggedSlots: number;
  /** All 6 main slots logged: intake is usable by the energy model. */
  complete: boolean;
  /** Share of logged main meals eaten as planned or swapped (not partial/skipped). */
  adherence: number | null;
}

export function estimateIntake(logs: MealLog[], plan?: DayMealPlan): IntakeEstimate {
  let kcal = 0;
  let protein = 0;
  let onPlan = 0;
  const slots = new Set<string>();
  for (const l of logs) {
    const item = l.itemId ? FOODS[l.itemId] : null;
    const baseK = l.kcal ?? (l.slot !== 'extra' && plan ? plan.meals.find((m) => m.slot === l.slot && m.item.id === l.itemId)?.kcal : undefined) ?? item?.kcal ?? 0;
    const baseP = l.protein ?? item?.protein ?? 0;
    const f = l.exact && l.status !== 'skipped' ? 1 : FACTOR[l.status];
    kcal += baseK * f;
    protein += baseP * f;
    if (l.slot !== 'extra' && l.slot !== 'addon') {
      slots.add(l.slot);
      if (l.status === 'planned') onPlan++;
    }
  }
  if (slots.size >= 3) kcal += OIL_BUFFER_KCAL;
  return {
    kcal: Math.round(kcal),
    protein: Math.round(protein),
    loggedSlots: slots.size,
    complete: slots.size >= SLOT_ORDER.length,
    adherence: slots.size ? onPlan / slots.size : null,
  };
}

/** Minimum logging mode: one daily answer instead of per-meal logs. */
export function intakeFromDailyAnswer(answer: 'yes' | 'mostly' | 'no', plan: DayMealPlan): IntakeEstimate | null {
  if (answer === 'no') return null;
  return {
    kcal: answer === 'yes' ? plan.plannedKcal : Math.round(plan.plannedKcal * 1.05),
    protein: answer === 'yes' ? plan.plannedProtein : Math.round(plan.plannedProtein * 0.9),
    loggedSlots: SLOT_ORDER.length,
    complete: true,
    adherence: answer === 'yes' ? 1 : 0.75,
  };
}
