import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { addDays, estimateIntake } from '@/engine';
import { getDayNutrition, getMealLogs, today, type DayNutrition } from '@/data/repo';
import { findFood, frequentFoods } from '@/data/food';
import { useEngine } from '@/state/engine';
import { Card, ListRow, Loading, Meter, PageHeader, Screen, Seg, Sep, Title } from '@/ui/kit';
import { C } from '@/ui/theme';
import { dayMonth, shortDate } from '@/ui/format';

interface DayRow {
  date: string;
  kcal: number;
  protein: number;
  meals: number;
  guess?: DayNutrition['guess'];
  out?: boolean;
}

/** Food log: days by week, hit or miss; weeks; top foods. */
export default function FoodHistoryScreen() {
  const db = useSQLiteContext();
  const { output, input } = useEngine();
  const start = input?.profile.programStart;
  const [days, setDays] = useState<DayRow[] | null>(null);
  const [top, setTop] = useState<string[]>([]);
  const [view, setView] = useState<'days' | 'weeks' | 'top'>('days');

  useFocusEffect(
    useCallback(() => {
      (async () => {
        const t = today();
        const out: DayRow[] = [];
        for (let i = 0; i < 28; i++) {
          const date = addDays(t, -i);
          if (start && date < start && i > 0) break;
          const logs = await getMealLogs(db, date);
          const dn = await getDayNutrition(db, date);
          const est = estimateIntake(logs);
          out.push({ date, kcal: est.kcal, protein: est.protein, meals: est.loggedSlots, guess: dn.guess, out: dn.dinnerOut });
        }
        setDays(out);
        setTop(await frequentFoods(db, 12));
      })();
    }, [db, start]),
  );

  if (!days || !output) return <Loading />;
  const todayPlan = output.week.find((d) => d.date === output.today)!;
  const target = todayPlan.kcalTarget;
  const pTarget = todayPlan.proteinTarget;
  const week = days.slice(0, 7);
  const logged = week.filter((d) => d.meals >= 3);
  const avg = (k: 'kcal' | 'protein', xs = logged) => (xs.length ? Math.round(xs.reduce((a, d) => a + d[k], 0) / xs.length) : 0);
  const hit = logged.filter((d) => d.protein >= pTarget * 0.95).length;

  const status = (d: DayRow): { text: string; color: string } => {
    if (d.meals === 0) return d.guess ? { text: 'Guess', color: C.blue } : { text: d.date === output.today ? 'Today' : 'Not logged', color: C.muted };
    if (d.kcal > target * 1.1) return { text: 'Over', color: C.orange };
    if (d.kcal < target * 0.85 && d.date !== output.today) return { text: 'Under', color: C.yellow };
    return { text: 'On target', color: C.accent };
  };
  const label = (d: DayRow) => `${d.date === output.today ? 'Today' : shortDate(d.date).split(' ')[0]}${d.out ? ' · ate out' : ''}${d.meals === 0 && d.date !== output.today ? ' · not logged' : ''}`;

  const weeks = [0, 1, 2, 3]
    .map((w) => days.slice(w * 7, w * 7 + 7))
    .filter((w) => w.length)
    .map((w) => {
      const l = w.filter((d) => d.meals >= 3);
      return { from: w[w.length - 1].date, to: w[0].date, kcal: avg('kcal', l), protein: avg('protein', l), n: l.length, hit: l.filter((d) => d.protein >= pTarget * 0.95).length };
    });

  return (
    <Screen header={<PageHeader over="Last 7 days" />}>
      <Title title="Food history" />
      <Seg
        value={view}
        onChange={setView}
        options={[
          { value: 'days', label: 'Days' },
          { value: 'weeks', label: 'Weeks' },
          { value: 'top', label: 'Top foods' },
        ]}
      />
      {view === 'days' ? (
        <>
          <Card>
            <Meter label="Average protein" value={avg('protein')} target={pTarget} unit="g a day" color={C.accent} note={`Hit target on ${hit} of ${Math.max(logged.length, 7)} days`} />
            <Meter label="Average calories" value={avg('kcal')} target={target} unit="kcal a day" color={C.violet} note={logged.length ? (Math.abs(avg('kcal') - target) <= target * 0.05 ? 'On target' : avg('kcal') > target ? 'Over target' : 'Under target') : 'Log a few days to see this'} />
          </Card>
          <Card pad={false}>
            {days.slice(0, 14).map((d, i) => {
              const s = status(d);
              const fill = d.meals === 0 && !d.guess && d.date !== output.today;
              return (
                <View key={d.date}>
                  {i ? <Sep /> : null}
                  <ListRow
                    title={label(d)}
                    sub={d.meals ? `${d.kcal.toLocaleString('en-IN')} kcal · ${d.protein} g protein` : d.guess ? 'Filled in as planned' : fill ? 'Tap to fill a guess' : 'Nothing yet'}
                    right={s.text}
                    rightColor={s.color}
                    onPress={() => router.push(fill ? { pathname: '/food/missed', params: { date: d.date } } : { pathname: '/food/day', params: { date: d.date } })}
                  />
                </View>
              );
            })}
          </Card>
        </>
      ) : view === 'weeks' ? (
        <Card pad={false}>
          {weeks.map((w, i) => (
            <View key={w.from}>
              {i ? <Sep /> : null}
              <ListRow title={`${dayMonth(w.from)} – ${dayMonth(w.to)}`} sub={w.n ? `${w.kcal.toLocaleString('en-IN')} kcal · ${w.protein} g protein a day · ${w.n} days logged` : 'Not logged'} right={w.n ? `${w.hit}/7 protein` : undefined} rightColor={C.accent} chevron={false} />
            </View>
          ))}
        </Card>
      ) : (
        <Card pad={false}>
          {top.length ? (
            top.map((id, i) => {
              const f = findFood(id);
              return f ? (
                <View key={id}>
                  {i ? <Sep /> : null}
                  <ListRow title={f.name} sub={`#${i + 1} most logged`} chevron={false} />
                </View>
              ) : null;
            })
          ) : (
            <ListRow title="No foods logged yet" chevron={false} />
          )}
        </Card>
      )}
    </Screen>
  );
}
