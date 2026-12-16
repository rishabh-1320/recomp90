import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { saveDayNutrition, today } from '@/data/repo';
import { useFoodDay } from '@/state/foodDay';
import { waterTarget } from '@/state/today';
import { Btn, Card, ListRow, Loading, Meter, PageHeader, Screen, Sep, Tick, Title } from '@/ui/kit';
import { C } from '@/ui/theme';

const SUPPS = [
  { id: 'creatine', title: 'Creatine', sub: '5 g · with your shake' },
  { id: 'd3', title: 'Vitamin D3', sub: '2,000 IU · with lunch' },
  { id: 'whey', title: 'Whey protein', sub: '1 scoop · after gym' },
];

/** Water and supplements: glasses of 250 ml, run-day +0.5 L, daily supplement ticks. */
export default function WaterScreen() {
  const p = useLocalSearchParams<{ date?: string }>();
  const date = p.date ?? today();
  const { db, engine, data, built, reload } = useFoodDay(date);
  if (!data || !built) return <Loading />;
  const water = data.dn.waterL ?? 0;
  const target = waterTarget(built.dayKind);
  const left = Math.max(0, target - water);
  const glasses = Math.ceil(left / 0.25);
  const supps = data.dn.supps ?? (data.dn.creatine ? ['creatine'] : []);

  const add = async (l: number) => {
    await saveDayNutrition(db, date, { waterL: Math.max(0, Math.round((water + l) * 100) / 100) });
    await reload();
    engine.refresh();
  };
  const tick = async (id: string) => {
    const next = supps.includes(id) ? supps.filter((s) => s !== id) : [...supps, id];
    await saveDayNutrition(db, date, { supps: next, creatine: next.includes('creatine') });
    await reload();
  };

  return (
    <Screen header={<PageHeader over={date === today() ? 'Today' : date} />}>
      <Title eyebrow="Each glass = 250 ml" title="Water" />
      <Card title="Water today">
        <Meter
          label="Water"
          value={water}
          target={target}
          unit="L"
          color={C.blue}
          fmt={(v) => v.toFixed(1)}
          note={left > 0 ? `${glasses} more glass${glasses === 1 ? '' : 'es'} · +0.5 L on run days` : 'Done for today'}
        />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Btn grow title="+ 1 glass" onPress={() => add(0.25)} />
          <Btn grow kind="secondary" title="+ 500 ml" onPress={() => add(0.5)} />
        </View>
        {water > 0 ? <Btn small kind="ghost" title="Undo a glass" onPress={() => add(-0.25)} /> : null}
      </Card>
      <Card title="Supplements" pad={false}>
        {SUPPS.map((s, i) => (
          <View key={s.id}>
            {i ? <Sep /> : null}
            <ListRow icon="pill" title={s.title} sub={s.sub} chevron={false} onPress={() => tick(s.id)} trail={<Tick on={supps.includes(s.id)} />} />
          </View>
        ))}
      </Card>
    </Screen>
  );
}
