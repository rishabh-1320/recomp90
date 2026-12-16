import { useState } from 'react';
import { View } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';
import { addDays } from '@/engine';
import { saveCheckIn, today } from '@/data/repo';
import { useEngine } from '@/state/engine';
import { dateTicks, weightSeries, weeklyRate } from '@/state/stats';
import { Btn, Card, ListRow, Loading, NumInput, PageHeader, Screen, Seg, Sep, Sheet, Stat, T, Tag, Title } from '@/ui/kit';
import { LineChart } from '@/ui/charts';
import { dayMonth } from '@/ui/format';
import { C } from '@/ui/theme';

type Range = '4w' | '12w' | 'all';
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const hm = (iso?: string) => {
  if (!iso) return null;
  const d = new Date(iso);
  const h = d.getHours();
  return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

/** Weight log: daily weigh-ins (scale or manual) and the 7-day average. */
export default function WeightLog() {
  const db = useSQLiteContext();
  const { input, refresh } = useEngine();
  const [range, setRange] = useState<Range>('4w');
  const [edit, setEdit] = useState<{ date: string; kg: number } | null>(null);
  if (!input) return <Loading />;

  const all = weightSeries(input);
  const from = range === '4w' ? addDays(input.today, -27) : range === '12w' ? addDays(input.today, -83) : '0000';
  const s = all.filter((p) => p.date >= from);
  const rate = weeklyRate(input);
  const byDate = new Map(input.checkIns.map((c) => [c.date, c]));
  const fat = new Map(input.measurements.filter((m) => m.bodyFatPct != null).map((m) => [m.date, m.bodyFatPct!]));
  const entries = [...s].reverse();

  const save = async () => {
    if (!edit) return;
    await saveCheckIn(db, { date: edit.date, weightKg: Math.round(edit.kg * 10) / 10, weightSource: 'manual', weighTime: new Date().toISOString() });
    setEdit(null);
    await refresh();
  };

  return (
    <Screen header={<PageHeader action="+ Add" onAction={() => setEdit({ date: today(), kg: all.at(-1)?.raw ?? input.profile.startWeightKg })} />}>
      <Title eyebrow="Daily weigh-ins and the trend" title="Weight" />
      <Seg
        options={[
          { value: '4w', label: '4 weeks' },
          { value: '12w', label: '12 weeks' },
          { value: 'all', label: 'All' },
        ]}
        value={range}
        onChange={setRange}
      />
      <Card>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Stat label="7-day average" value={all.length ? all.at(-1)!.avg.toFixed(1) : '–'} unit="kg" />
          <Stat label="Change per week" value={rate == null ? '–' : `${rate > 0 ? '+' : rate < 0 ? '−' : ''}${Math.abs(rate).toFixed(1)}`} unit="kg" color={rate != null && rate <= 0 ? C.accent : undefined} />
        </View>
        {s.length >= 2 ? <LineChart points={s.map((p) => p.avg)} dots={s.map((p) => p.raw)} labels={dateTicks(s.map((p) => p.date), 4, dayMonth)} /> : <T k="muted">Weigh in on 2 mornings to see the trend.</T>}
        <T k="small" color={C.muted}>
          Line = 7-day average. Daily weight jumps with water and food; the average shows the real trend.
        </T>
      </Card>
      <Card pad={false}>
        {entries.length === 0 ? (
          <View style={{ padding: 20 }}>
            <T k="muted">No weigh-ins yet. Tap + Add, or connect your scale in Coach › Devices.</T>
          </View>
        ) : null}
        {entries.map((p, i) => {
          const c = byDate.get(p.date);
          const d = new Date(p.date + 'T12:00:00');
          const sub = [fat.has(p.date) ? `Body fat ${fat.get(p.date)}%` : null, hm(c?.weighTime)].filter(Boolean).join(' · ') || (c?.weightSource === 'scale' ? 'Scale sync' : 'Typed in');
          return (
            <View key={p.date}>
              {i ? <Sep /> : null}
              <ListRow title={`${WD[d.getDay()]} ${d.getDate()} · ${p.raw.toFixed(1)} kg`} sub={sub} chevron={false} onPress={() => setEdit({ date: p.date, kg: p.raw })} trail={<Tag text={c?.weightSource === 'scale' ? 'Scale' : 'Manual'} color={c?.weightSource === 'scale' ? C.blue : C.muted} />} />
            </View>
          );
        })}
      </Card>
      <Sheet visible={!!edit} onClose={() => setEdit(null)} title={edit?.date === today() ? 'Weight today' : `Weight · ${edit ? dayMonth(edit.date) : ''}`} sub="Morning, after the toilet, before food." footer={<Btn title="Save" onPress={save} />}>
        {edit ? (
          <View style={{ alignItems: 'center' }}>
            <NumInput big width={140} value={edit.kg} onChange={(v) => setEdit({ ...edit, kg: v })} unit="kg" format={(v) => v.toFixed(1)} />
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}
