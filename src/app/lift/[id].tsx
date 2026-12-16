import { Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { addDays, getExercise } from '@/engine';
import { useEngine } from '@/state/engine';
import { dateTicks, topSets } from '@/state/stats';
import { Card, ListRow, Loading, Num, PageHeader, Screen, Sep, T, Tag, Title } from '@/ui/kit';
import { LineChart } from '@/ui/charts';
import { dayMonth, kg, shortDate } from '@/ui/format';
import { C, F } from '@/ui/theme';

/** Lift detail: estimated 1-rep max over time and every top set. */
export default function LiftProgress() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { input, output } = useEngine();
  if (!input || !output) return <Loading />;
  const ex = getExercise(id);
  const lift = output.lifts.find((l) => l.exerciseId === id);
  const pts = lift?.points ?? [];
  const tops = topSets(input, id);
  const best = tops.reduce((m, t) => Math.max(m, t.e1), 0);
  const since = pts.filter((p) => p.date >= addDays(input.today, -28));
  const base = since[0] ?? pts[0];
  const delta = lift?.e1rm != null && base ? lift.e1rm - base.e1rm : null;

  return (
    <Screen header={<PageHeader action="How to" onAction={() => router.push({ pathname: '/exercise/[id]', params: { id } })} />}>
      <Title eyebrow="Strength over time" title={ex?.name ?? id} />
      <Card title="Estimated 1-rep max">
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <Num value={lift?.e1rm ? lift.e1rm.toFixed(1) : '–'} unit="kg" size={34} />
          {delta != null ? (
            <Text style={{ color: delta >= 0 ? C.accent : C.yellow, fontFamily: F.semi, fontSize: 14 }}>
              {delta >= 0 ? '+' : '−'}
              {Math.abs(delta).toFixed(1)} kg <Text style={{ color: C.muted, fontFamily: F.body }}>in 4 weeks</Text>
            </Text>
          ) : null}
        </View>
        {pts.length >= 2 ? <LineChart points={pts.map((p) => p.e1rm)} labels={dateTicks(pts.map((p) => p.date), 4, dayMonth)} /> : <T k="muted">Two sessions draw the curve.</T>}
        <T k="small" color={C.muted}>
          The most you could lift once, worked out from your sets. Higher = stronger.
        </T>
      </Card>
      <Card title="Top sets" pad={false}>
        {tops.length === 0 ? (
          <View style={{ paddingHorizontal: 20, paddingBottom: 12 }}>
            <T k="muted">No sets logged yet.</T>
          </View>
        ) : null}
        {tops.map((t, i) => (
          <View key={t.sessionId}>
            {i ? <Sep /> : null}
            <ListRow
              title={t.date === input.today ? 'Today' : shortDate(t.date)}
              sub={`${t.sets} set${t.sets === 1 ? '' : 's'}, ${t.repsMin === t.repsMax ? `${t.repsMax}` : `${t.repsMin}–${t.repsMax}`} reps at ${kg(t.kg)}`}
              trail={t.e1 === best ? <Tag text="Best" /> : undefined}
              onPress={() => router.push({ pathname: '/history/[id]', params: { id: t.sessionId } })}
            />
          </View>
        ))}
      </Card>
    </Screen>
  );
}
