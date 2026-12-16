import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { SLOT_INFO, estimateIntake, type DailyCheckIn, type DayMealPlan, type MealLog, type PlannedDay, type SessionLog } from '@/engine';
import { getCheckIn, today } from '@/data/repo';
import { sumEntries } from '@/data/food';
import { planFor, loadFoodDay, type FoodDayData } from './foodDay';
import { useEngine } from './engine';
import { RUN_NAME, dayNumber } from './stats';
import { hhmmToMin } from '@/ui/format';

export type DayKind = 'gym' | 'run' | 'rest';

export interface ClockItem {
  key: string;
  min: number;
  title: string;
  sub?: string;
  kind: 'checkin' | 'meal' | 'workout' | 'run' | 'wind' | 'addon';
  done: boolean;
  skipped?: boolean;
  slot?: string;
}

export function waterTarget(kind: DayKind): number {
  return kind === 'run' ? 4.0 : 3.5;
}

/** Everything the Today tab and Day log need, recomputed on focus. */
export function useToday() {
  const db = useSQLiteContext();
  const engine = useEngine();
  const [food, setFood] = useState<FoodDayData | null>(null);
  const [checkIn, setCheckIn] = useState<DailyCheckIn | null>(null);
  const [nowMin, setNowMin] = useState(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });
  const date = today();
  const reload = useCallback(async () => {
    const d = new Date();
    setNowMin(d.getHours() * 60 + d.getMinutes());
    setFood(await loadFoodDay(db, date));
    setCheckIn(await getCheckIn(db, date));
  }, [db, date]);
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  const { input, output, active } = engine;
  if (!input || !output || !food) return { ready: false as const, engine, reload, db };

  const day = (output.week.find((d) => d.date === output.today) ?? output.week[0]) as PlannedDay;
  const kind: DayKind = day.slot.kind === 'gym' && day.status !== 'skipped' ? 'gym' : day.slot.kind === 'run' && day.status !== 'skipped' ? 'run' : 'rest';
  const built = planFor(engine, date, food.dn)!;
  const plan: DayMealPlan = built.plan;
  const intake = estimateIntake(food.logs, plan);
  const fibre = Math.round(sumEntries(food.entries).fibre);
  const sessionToday: SessionLog | undefined = [...input.sessions].reverse().find((s) => s.date === date);
  const runToday = input.runs.find((r) => r.date === date);
  const logOf = (slot: string): MealLog | undefined => food.logs.find((l) => l.slot === slot);
  const gymMin = hhmmToMin(input.profile.gymStart);

  const items: ClockItem[] = [];
  items.push({ key: 'checkin', min: 6 * 60 + 45, title: 'Morning check-in', sub: checkIn?.readiness ? { green: 'Ready', yellow: 'Take it lighter', red: 'Recovery day' }[checkIn.readiness] : '20 seconds', kind: 'checkin', done: !!checkIn?.readiness || checkIn?.sleepHours != null });
  for (const m of plan.meals) {
    const l = logOf(m.slot);
    items.push({
      key: m.slot,
      min: hhmmToMin(SLOT_INFO[m.slot].time),
      title: SLOT_INFO[m.slot].label,
      sub: l?.status === 'skipped' ? 'Skipped' : `${l ? 'Logged · ' : ''}${m.item.name}`,
      kind: 'meal',
      done: !!l && l.status !== 'skipped',
      skipped: l?.status === 'skipped',
      slot: m.slot,
    });
  }
  if (plan.addon) {
    const l = logOf('addon');
    items.push({ key: 'addon', min: 8 * 60 + 30, title: 'Run-day carbs', sub: `${plan.addon.name} · +${plan.addon.kcal} kcal for the run`, kind: 'addon', done: !!l && l.status !== 'skipped', skipped: l?.status === 'skipped' });
  }
  if (kind === 'gym' && day.session) {
    const done = day.status === 'done' || !!sessionToday;
    items.push({
      key: 'workout',
      min: gymMin,
      title: day.session.name,
      sub: active ? 'In progress' : done && sessionToday ? `${sessionToday.durationMin ?? '–'} min · ${sessionToday.sets.filter((s) => !s.warmup).length} sets logged` : `${day.session.estimatedMinutes} min · ${day.session.exercises.length} exercises`,
      kind: 'workout',
      done,
    });
  }
  if (kind === 'run' && day.run) {
    items.push({
      key: 'run',
      min: 7 * 60,
      title: RUN_NAME[day.run.runType],
      sub: runToday ? `${runToday.distanceKm} km · ${Math.round(runToday.durationMin)} min` : `${day.run.distanceKm} km · watch will sync after`,
      kind: 'run',
      done: !!runToday,
    });
  }
  items.push({ key: 'wind', min: 22 * 60, title: 'Wind down', sub: 'Lights out by 11', kind: 'wind', done: false });
  items.sort((a, b) => a.min - b.min);

  const next = items.find((i) => !i.done && !i.skipped && i.kind !== 'wind' && i.min + 60 >= nowMin) ?? null;

  return {
    ready: true as const,
    engine,
    db,
    reload,
    input,
    output,
    active,
    date,
    day,
    kind,
    dayNo: dayNumber(input, date),
    plan,
    built,
    food,
    intake,
    fibre,
    checkIn,
    items,
    next,
    nowMin,
    sessionToday,
    runToday,
    waterL: food.dn.waterL ?? 0,
    waterTarget: waterTarget(kind),
  };
}

export type TodayData = Extract<ReturnType<typeof useToday>, { ready: true }>;
