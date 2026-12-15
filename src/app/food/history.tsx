import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { addDays, estimateIntake } from '@/engine';
import { getDayNutrition, getMealLogs, today, type DayNutrition } from '@/data/repo';
import { useEngine } from '@/state/engine';
import { Card, Loading, Pill, Row, Screen, T } from '@/ui/kit';
import { shortDate } from '@/ui/format';
import { C, F, S } from '@/ui/theme';

interface DayRow {
  date: string;
  kcal: number;
  protein: number;
  meals: number;
  guess?: DayNutrition['guess'];
}

const GUESS_LABEL = { plan: 'Guess: as planned', more: 'Guess: ate more', less: 'Guess: ate less' } as const;

export default function FoodHistoryScreen() {
  const db = useSQLiteContext();
  const { output, input } = useEngine();
  const start = input?.profile.programStart;
  const [days, setDays] = useState<DayRow[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      (async () => {
        const t = today();
        const out: DayRow[] = [];
        for (let i = 0; i < 14; i++) {
          const date = addDays(t, -i);
          if (start && date < start && i > 0) break;
          const logs = await getMealLogs(db, date);
          const dn = await getDayNutrition(db, date);
          const est = estimateIntake(logs);
          out.push({ date, kcal: est.kcal, protein: est.protein, meals: est.loggedSlots, guess: dn.guess });
        }
        setDays(out);
      })();
    }, [db, start]),
  );

  if (!days || !output) return <Loading />;
  const todayPlan = output.week.find((d) => d.date === output.today)!;
  const target = todayPlan.kcalTarget;
  const pTarget = todayPlan.proteinTarget;
  const logged = days.filter((d) => d.meals >= 4 && d.date !== output.today);
  const avg = (k: 'kcal' | 'protein') => (logged.length ? Math.round(logged.reduce((a, d) => a + d[k], 0) / logged.length) : null);

  const status = (d: DayRow): { text: string; color: string } => {
    if (d.meals === 0) return d.guess ? { text: GUESS_LABEL[d.guess], color: C.blue } : { text: d.date === output.today ? 'Today' : 'Not logged', color: C.dim };
    if (d.meals < 4) return { text: `${d.meals} of 6 meals`, color: C.muted };
    if (d.kcal > target * 1.1) return { text: 'Over', color: C.orange };
    if (d.kcal < target * 0.85) return { text: 'Under', color: C.yellow };
    return { text: 'On target', color: C.accent };
  };

  return (
    <Screen edges={['bottom']}>
      <Card>
        <T k="label">Last 2 weeks · {logged.length} fully logged days</T>
        <Row>
          <View style={{ flex: 1 }}>
            <T style={{ fontFamily: F.head, fontSize: 24 }} color={C.violet}>{avg('kcal') ?? '–'}</T>
            <T k="muted">avg kcal · target {target}</T>
          </View>
          <View style={{ flex: 1 }}>
            <T style={{ fontFamily: F.head, fontSize: 24 }} color={C.accent}>{avg('protein') != null ? `${avg('protein')} g` : '–'}</T>
            <T k="muted">avg protein · target {pTarget} g</T>
          </View>
        </Row>
        <T k="muted">Tap a day to see or fix it. Days with nothing logged can get a quick guess, which counts half.</T>
      </Card>
      <Card style={{ gap: 0, paddingVertical: S.sm }}>
        {days.map((d, i) => {
          const s = status(d);
          const fill = d.meals === 0 && !d.guess && d.date !== output.today;
          return (
            <Pressable
              key={d.date}
              accessibilityRole="button"
              onPress={() => router.push(fill ? { pathname: '/food/missed', params: { date: d.date } } : { pathname: '/food/day', params: { date: d.date } })}
              style={({ pressed }) => ({ paddingVertical: S.md, borderTopWidth: i ? 1 : 0, borderTopColor: C.border, opacity: pressed ? 0.6 : 1 })}>
              <Row style={{ justifyContent: 'space-between' }}>
                <View style={{ flex: 1 }}>
                  <T>{shortDate(d.date)}</T>
                  <T k="muted" style={{ fontSize: 13 }}>{d.meals ? `${d.kcal} kcal · ${d.protein} g protein` : fill ? 'Tap to fill a guess' : ' '}</T>
                </View>
                <Pill text={s.text} color={s.color} />
              </Row>
            </Pressable>
          );
        })}
      </Card>
    </Screen>
  );
}
