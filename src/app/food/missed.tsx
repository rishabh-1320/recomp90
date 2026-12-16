import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { addDays } from '@/engine';
import { saveDayNutrition, today, type DayNutrition } from '@/data/repo';
import { useEngine } from '@/state/engine';
import { Btn, Loading, Option, PageHeader, Screen, T, Title } from '@/ui/kit';
import { shortDate } from '@/ui/format';

/** Fill a missed day: one tap, counts half. */
export default function MissedDayScreen() {
  const db = useSQLiteContext();
  const { refresh, output } = useEngine();
  const p = useLocalSearchParams<{ date?: string }>();
  const date = p.date ?? addDays(today(), -1);
  const [pick, setPick] = useState<NonNullable<DayNutrition['guess']> | 'unsure' | null>(null);
  if (!output) return <Loading />;
  const kcal = output.week.find((d) => d.date === date)?.kcalTarget ?? output.week[0].kcalTarget;
  const options: { id: NonNullable<DayNutrition['guess']> | 'unsure'; title: string; sub: string }[] = [
    { id: 'plan', title: 'Mostly as planned', sub: `Logs your plan · ${kcal.toLocaleString('en-IN')} kcal` },
    { id: 'more', title: 'Ate more than planned', sub: 'Plan + about 400 kcal' },
    { id: 'less', title: 'Ate less than planned', sub: 'Plan − about 400 kcal' },
    { id: 'unsure', title: 'Not sure', sub: 'Leave it blank' },
  ];

  const save = async () => {
    if (!pick) return;
    await saveDayNutrition(db, date, { guess: pick === 'unsure' ? undefined : pick });
    await refresh();
    router.back();
  };

  return (
    <Screen header={<PageHeader close over={date === addDays(today(), -1) ? 'Yesterday' : shortDate(date)} />} footer={<Btn title="Save" disabled={!pick} onPress={save} />}>
      <Title eyebrow="Meals weren’t logged. One tap is enough." title={`Fill in ${date === addDays(today(), -1) ? 'yesterday' : shortDate(date)}?`} />
      <View style={{ gap: 10 }}>
        {options.map((o) => (
          <Option key={o.id} title={o.title} sub={o.sub} selected={pick === o.id} onPress={() => setPick(o.id)} />
        ))}
      </View>
      <T k="muted">Guesses count half in your 2-week review. Blank days don’t count.</T>
      <Btn kind="ghost" title="Log the meals instead" onPress={() => router.replace({ pathname: '/food/day', params: { date } })} />
    </Screen>
  );
}
