import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { addDays, parse } from '@/engine';
import { useEngine } from '@/state/engine';
import { RUN_NAME, newBests } from '@/state/stats';
import { Card, ListRow, Loading, Meter, PageHeader, Screen, Seg, Sep, T, Title } from '@/ui/kit';
import { C } from '@/ui/theme';
import { pace, shortDate } from '@/ui/format';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Workout history: gym and runs, filter, month count. */
export default function WorkoutHistory() {
  const { input, output } = useEngine();
  const [f, setF] = useState<'all' | 'gym' | 'runs'>('all');
  if (!input || !output) return <Loading />;
  const t = input.today;
  const month = t.slice(0, 7);
  const items = [
    ...input.sessions.map((s) => ({ kind: 'gym' as const, id: s.id, date: s.date, s })),
    ...input.runs.map((r) => ({ kind: 'run' as const, id: r.id, date: r.date, r })),
  ].sort((a, b) => b.date.localeCompare(a.date));
  const shown = items.filter((i) => f === 'all' || (f === 'gym' ? i.kind === 'gym' : i.kind === 'run'));
  const doneMonth = items.filter((i) => i.date.startsWith(month)).length;
  let planned = 0;
  for (let d = `${month}-01`; d <= t; d = addDays(d, 1)) if (d >= input.profile.programStart) planned += input.profile.weekLayout[parse(d).getUTCDay()].kind !== 'rest' ? 1 : 0;
  const ov = Object.entries(input.dayOverrides ?? {}).filter(([d]) => d.startsWith(month));
  const missed = output.week.filter((d) => d.status === 'missed').length;
  const moved = ov.filter(([, o]) => o.reason === 'movedHere').length;

  return (
    <Screen header={<PageHeader over={MONTHS[Number(month.slice(5)) - 1]} />}>
      <Title title="Workout history" />
      <Seg
        value={f}
        onChange={setF}
        options={[
          { value: 'all', label: 'All' },
          { value: 'gym', label: 'Gym' },
          { value: 'runs', label: 'Runs' },
        ]}
      />
      <Card>
        <Meter label="Workouts this month" value={doneMonth} target={Math.max(doneMonth, planned)} unit="planned" color={C.accent} note={`${missed} missed · ${moved} moved`} />
      </Card>
      <Card pad={false}>
        {shown.length ? (
          shown.slice(0, 60).map((i, k) => (
            <View key={i.id}>
              {k ? <Sep /> : null}
              {i.kind === 'gym' ? (
                <ListRow
                  icon="train"
                  title={i.s.templateId ? `Full Body ${i.s.templateId}` : 'Workout'}
                  sub={`${i.date === t ? 'Today' : shortDate(i.date)} · ${i.s.mode === 'express' ? 'Short version · ' : ''}${i.s.durationMin ?? '–'} min${(() => {
                    const b = newBests(input, i.s).length;
                    return b ? ` · ${b} best${b > 1 ? 's' : ''}` : '';
                  })()}`}
                  onPress={() => router.push({ pathname: '/history/[id]', params: { id: i.id } })}
                />
              ) : (
                <ListRow icon="run" iconColor={C.blue} title={RUN_NAME[i.r.runType]} sub={`${i.date === t ? 'Today' : shortDate(i.date)} · ${i.r.distanceKm} km · ${i.r.runType === 'tempo' ? `${pace(i.r.durationMin / i.r.distanceKm)} per km` : `${Math.round(i.r.durationMin)} min`}`} onPress={() => router.push({ pathname: '/history/[id]', params: { id: i.id } })} />
              )}
            </View>
          ))
        ) : (
          <View style={{ padding: 20 }}>
            <T k="muted">Nothing logged yet.</T>
          </View>
        )}
      </Card>
    </Screen>
  );
}
