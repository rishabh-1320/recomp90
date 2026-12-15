import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { saveDayNutrition, today, type DayNutrition } from '@/data/repo';
import { useEngine } from '@/state/engine';
import { Btn, Card, Screen, T } from '@/ui/kit';
import { shortDate } from '@/ui/format';
import { C, S } from '@/ui/theme';

const OPTIONS: { id: NonNullable<DayNutrition['guess']> | 'unsure'; title: string; sub: string }[] = [
  { id: 'plan', title: 'Mostly as planned', sub: 'Counts as your plan for the day.' },
  { id: 'more', title: 'Ate more', sub: 'About 400 kcal over plan.' },
  { id: 'less', title: 'Ate less', sub: 'About 400 kcal under plan.' },
  { id: 'unsure', title: 'Not sure', sub: 'Leave this day out of the review.' },
];

export default function MissedDayScreen() {
  const db = useSQLiteContext();
  const { refresh } = useEngine();
  const p = useLocalSearchParams<{ date?: string }>();
  const date = p.date ?? today();
  const [pick, setPick] = useState<(typeof OPTIONS)[number]['id'] | null>(null);

  const save = async () => {
    if (!pick) return;
    await saveDayNutrition(db, date, { guess: pick === 'unsure' ? undefined : pick });
    await refresh();
    router.back();
  };

  return (
    <Screen edges={['bottom']} footer={<Btn title="Save" disabled={!pick} onPress={save} />}>
      <T k="h2">How did {shortDate(date)} go?</T>
      <T k="muted">A rough guess is better than a blank. Guesses count half in your 2-week calorie review.</T>
      <View style={{ gap: S.sm }}>
        {OPTIONS.map((o) => (
          <Pressable key={o.id} accessibilityRole="button" accessibilityState={{ selected: pick === o.id }} onPress={() => setPick(o.id)}>
            <Card style={pick === o.id ? { borderColor: C.accent, borderWidth: 2 } : undefined}>
              <T k="h3">{o.title}</T>
              <T k="muted">{o.sub}</T>
            </Card>
          </Pressable>
        ))}
      </View>
      <Btn kind="ghost" title="Log the meals instead" onPress={() => router.replace({ pathname: '/food/day', params: { date } })} />
    </Screen>
  );
}
