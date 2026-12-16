import { Image, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { addDays, weekStart } from '@/engine';
import { useEngine } from '@/state/engine';
import { dayNumber, measureSpan } from '@/state/stats';
import { Card, ListRow, Loading, PageHeader, Screen, Sep, T, Title } from '@/ui/kit';
import { C } from '@/ui/theme';

const ROWS = [
  { key: 'waistCm', title: 'Waist', sub: 'At belly button', lower: true },
  { key: 'chestCm', title: 'Chest', sub: 'Under the arms' },
  { key: 'armCm', title: 'Upper arm', sub: 'Flexed' },
  { key: 'thighCm', title: 'Thigh', sub: 'Widest point' },
  { key: 'hipsCm', title: 'Hips', sub: 'Widest point', lower: true },
] as const;

/** Body log: measurements (latest and change) and progress photos by day. */
export default function BodyLog() {
  const { input } = useEngine();
  if (!input) return <Loading />;
  const nextMon = addDays(weekStart(input.today), 7);
  const photos = input.measurements.filter((m) => m.photos?.length);

  return (
    <Screen header={<PageHeader action="Measure" onAction={() => router.push('/measure')} />}>
      <Title eyebrow="Measurements every 2 weeks" title="Body" />
      <Card pad={false}>
        {ROWS.map((r, i) => {
          const s = measureSpan(input, r.key);
          const d = s?.prev != null ? Math.round((s.last - s.prev) * 10) / 10 : null;
          const good = d == null || d === 0 ? null : 'lower' in r ? d < 0 : d > 0;
          return (
            <View key={r.key}>
              {i ? <Sep /> : null}
              <ListRow
                title={r.title}
                sub={r.key === 'waistCm' ? `${r.sub} · next Mon ${new Date(nextMon + 'T12:00:00').getDate()}` : r.sub}
                right={s ? `${s.last.toFixed(1)} cm${d != null ? `  ${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d)}` : ''}` : 'Not measured'}
                rightColor={good == null ? C.muted : good ? C.accent : C.yellow}
                onPress={() => router.push('/measure')}
              />
            </View>
          );
        })}
      </Card>
      <Card title="Photos" link="Add" onLink={() => router.push('/measure')}>
        <T k="small" color={C.muted}>
          Front · side · back. Same light, same pose. Stored only on this phone.
        </T>
        {photos.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {photos.map((m) => (
              <View key={m.date} style={{ gap: 6, alignItems: 'center' }}>
                <Image source={{ uri: m.photos![0] }} style={{ width: 96, height: 128, borderRadius: 12, backgroundColor: C.cardAlt }} />
                <T k="small" color={C.muted}>{`Day ${dayNumber(input, m.date)}`}</T>
              </View>
            ))}
          </ScrollView>
        ) : (
          <T k="muted">No photos yet. Take Day 1 photos now: they matter most later.</T>
        )}
      </Card>
    </Screen>
  );
}
