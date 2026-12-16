import { useState } from 'react';
import { View } from 'react-native';
import { prepPlan, useMenu } from '@/state/menu';
import { Card, Hero, ListRow, Loading, PageHeader, Screen, Sep, Tick, Title } from '@/ui/kit';

const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Batch cooking for the next 4 days, built from the menu. */
export default function MealPrep() {
  const { engine, days } = useMenu();
  const [done, setDone] = useState<string[]>([]);
  if (!days || !engine.input) return <Loading />;
  const { tasks, covered, total } = prepPlan(days);
  const mins = tasks.reduce((a, t) => a + t.minutes, 0);
  const restDay = DAY[engine.input.profile.restDay] ?? 'Rest day';

  return (
    <Screen header={<PageHeader over={restDay} />}>
      <Title eyebrow={`${mins} min saves ~${Math.max(1, Math.round((tasks.length * 25) / 60))} hours this week`} title={`${restDay} meal prep`} />
      <Card pad={false}>
        {tasks.map((t, k) => (
          <View key={t.title}>
            {k ? <Sep /> : null}
            <ListRow
              title={t.title}
              sub={`${t.sub} · ${t.minutes} min`}
              chevron={false}
              onPress={() => setDone((d) => (d.includes(t.title) ? d.filter((x) => x !== t.title) : [...d, t.title]))}
              trail={<Tick on={done.includes(t.title)} />}
            />
          </View>
        ))}
      </Card>
      <Hero sub={`Prep covers ${covered} of ${total} breakfasts, lunches and dinners in the next 4 days.`} />
    </Screen>
  );
}
