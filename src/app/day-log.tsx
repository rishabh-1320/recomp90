import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { SLOT_INFO, type MealSlot } from '@/engine';
import { getMealLogs, today } from '@/data/repo';
import { getEntries, sumEntries, type FoodEntry } from '@/data/food';
import { useEngine } from '@/state/engine';
import { RUN_NAME } from '@/state/stats';
import { Card, Loading, PageHeader, Screen, Seg, Sep, TimeRow, Title, T } from '@/ui/kit';
import { C } from '@/ui/theme';
import { clock, hhmmToMin, shortDate } from '@/ui/format';

type Filter = 'all' | 'train' | 'food' | 'body';
interface Ev {
  key: string;
  min: number;
  title: string;
  sub: string;
  group: Exclude<Filter, 'all'> | 'coach';
  go?: () => void;
}

/** Everything logged on one day, in time order, filterable. */
export default function DayLog() {
  const db = useSQLiteContext();
  const params = useLocalSearchParams<{ date?: string }>();
  const date = params.date ?? today();
  const { input } = useEngine();
  const [filter, setFilter] = useState<Filter>('all');
  const [food, setFood] = useState<{ entries: FoodEntry[]; logs: Awaited<ReturnType<typeof getMealLogs>> } | null>(null);
  const [coach, setCoach] = useState<{ explanation: string }[]>([]);

  useFocusEffect(
    useCallback(() => {
      (async () => {
        setFood({ entries: await getEntries(db, date), logs: await getMealLogs(db, date) });
        setCoach(await db.getAllAsync<{ explanation: string }>("SELECT explanation FROM decisions WHERE date = ? AND tier <= 5 AND rule_id NOT LIKE 'nutrition.energy' ORDER BY id", date));
      })();
    }, [db, date]),
  );
  if (!input || !food) return <Loading />;

  const evs: Ev[] = [];
  const ci = input.checkIns.find((c) => c.date === date);
  if (ci?.readiness || ci?.sleepHours != null) evs.push({ key: 'ci', min: 6 * 60 + 50, title: 'Morning check-in', sub: { green: 'Ready', yellow: 'Take it lighter', red: 'Recovery day' }[ci.readiness ?? 'green'], group: 'body', go: () => router.push('/check-in') });
  if (ci?.weightKg != null) evs.push({ key: 'w', min: 7 * 60, title: `Weight ${ci.weightKg.toFixed(1)} kg`, sub: 'Morning weigh-in', group: 'body', go: () => router.push('/weight') });
  const m = input.measurements.find((x) => x.date === date);
  if (m?.waistCm) evs.push({ key: 'm', min: 7 * 60 + 5, title: `Waist ${m.waistCm} cm`, sub: 'Measurement', group: 'body', go: () => router.push('/body') });
  for (const l of food.logs) {
    if (l.slot === 'extra' || l.slot === 'addon') continue;
    const es = food.entries.filter((e) => e.slot === l.slot);
    const t = es.length ? sumEntries(es) : { kcal: l.kcal ?? 0, protein: l.protein ?? 0 };
    const info = SLOT_INFO[l.slot as MealSlot];
    evs.push({
      key: 'meal' + l.slot,
      min: hhmmToMin(info?.time ?? '12:00 PM'),
      title: info?.label ?? l.slot,
      sub: l.status === 'skipped' ? 'Skipped' : `${Math.round(t.kcal)} kcal · ${Math.round(t.protein)} g protein`,
      group: 'food',
      go: () => router.push({ pathname: '/food/meal', params: { date, slot: l.slot } }),
    });
  }
  const extras = food.entries.filter((e) => e.slot === 'extra');
  if (extras.length) {
    const t = sumEntries(extras);
    evs.push({ key: 'extra', min: 21 * 60, title: 'Extra food', sub: `${Math.round(t.kcal)} kcal · ${Math.round(t.protein)} g protein`, group: 'food', go: () => router.push({ pathname: '/food/day', params: { date } }) });
  }
  for (const s of input.sessions.filter((x) => x.date === date)) {
    evs.push({ key: s.id, min: hhmmToMin(input.profile.gymStart), title: s.templateId ? `Full Body ${s.templateId}` : 'Workout', sub: `${s.durationMin ?? '–'} min · ${s.sets.filter((x) => !x.warmup).length} sets`, group: 'train', go: () => router.push({ pathname: '/history/[id]', params: { id: s.id } }) });
  }
  for (const r of input.runs.filter((x) => x.date === date)) {
    evs.push({ key: r.id, min: 7 * 60, title: RUN_NAME[r.runType], sub: `${r.distanceKm} km · ${Math.round(r.durationMin)} min`, group: 'train', go: () => router.push({ pathname: '/history/[id]', params: { id: r.id } }) });
  }
  coach.slice(0, 3).forEach((c, i) => evs.push({ key: 'c' + i, min: 10 * 60 + i, title: 'Coach update', sub: c.explanation, group: 'coach', go: () => router.push('/coach-log') }));
  evs.sort((a, b) => a.min - b.min);
  const shown = evs.filter((e) => filter === 'all' || e.group === filter);

  return (
    <Screen header={<PageHeader title={shortDate(date)} />}>
      <Title eyebrow="Everything you logged" title="Day log" />
      <Seg
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'all', label: 'All' },
          { value: 'train', label: 'Train' },
          { value: 'food', label: 'Food' },
          { value: 'body', label: 'Body' },
        ]}
      />
      <Card pad={false}>
        {shown.length ? (
          <View>
            {shown.map((e, i) => (
              <View key={e.key}>
                {i ? <Sep /> : null}
                <TimeRow time={clock(e.min)} title={e.title} sub={e.sub} state={e.sub === 'Skipped' ? 'skipped' : 'done'} onPress={e.go} />
              </View>
            ))}
          </View>
        ) : (
          <View style={{ padding: 20 }}>
            <T k="muted">Nothing logged here yet.</T>
          </View>
        )}
      </Card>
      <T k="muted" color={C.muted}>
        Tap an entry to open or fix it.
      </T>
    </Screen>
  );
}
