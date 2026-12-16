import { useCallback, useState } from 'react';
import type { SQLiteDatabase } from 'expo-sqlite';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { buildDayMeals, slotOn, type DayMealPlan, type DietMode, type ISODate, type MealLog } from '@/engine';
import type { EngineState } from '@/state/engine';
import { getDayNutrition, getMealLogs, type DayNutrition } from '@/data/repo';
import { getEntries, loadRecipes, type FoodEntry } from '@/data/food';
import { useEngine } from '@/state/engine';
import { rotatedChoices } from './menu';

/** The meal plan for any date: this week's targets, or today's targets for older days. */
export function planFor(engine: Pick<EngineState, 'input' | 'output'>, date: ISODate, dn: DayNutrition): { plan: DayMealPlan; mode: DietMode; runDay: boolean; dayKind: 'gym' | 'run' | 'rest' } | null {
  const { input, output } = engine;
  if (!input || !output) return null;
  const day = output.week.find((d) => d.date === date);
  const todayDay = output.week.find((d) => d.date === output.today)!;
  const slot = day?.slot ?? slotOn(input, date);
  const runDay = slot.kind === 'run' && day?.status !== 'skipped';
  const mode: DietMode = dn.mode ?? input.profile.dietMode ?? 'eggetarian';
  const kcal = day?.kcalTarget ?? todayDay.kcalTarget - (todayDay.slot.kind === 'run' ? input.profile.runDayCarbBumpKcal : 0) + (runDay ? input.profile.runDayCarbBumpKcal : 0);
  const plan = buildDayMeals({
    date,
    mode,
    targetKcal: kcal,
    proteinTarget: day?.proteinTarget ?? todayDay.proteinTarget,
    runDay,
    dinnerOut: !!dn.dinnerOut,
    week1Ramp: !!input.profile.week1ProteinRamp,
    programWeek: output.programWeek,
    choices: { ...rotatedChoices(input.profile, mode, date), ...dn.choices },
  });
  return { plan, mode, runDay, dayKind: slot.kind === 'gym' ? 'gym' : slot.kind === 'run' ? 'run' : 'rest' };
}

export interface FoodDayData {
  dn: DayNutrition;
  logs: (MealLog & { id: number })[];
  entries: FoodEntry[];
}

export async function loadFoodDay(db: SQLiteDatabase, date: ISODate): Promise<FoodDayData> {
  await loadRecipes(db);
  return { dn: await getDayNutrition(db, date), logs: await getMealLogs(db, date), entries: await getEntries(db, date) };
}

export function useFoodDay(date: ISODate) {
  const db = useSQLiteContext();
  const engine = useEngine();
  const [data, setData] = useState<FoodDayData | null>(null);
  const reload = useCallback(async () => {
    setData(await loadFoodDay(db, date));
  }, [db, date]);
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );
  const built = data ? planFor(engine, date, data.dn) : null;
  return { db, engine, data, reload, built };
}
