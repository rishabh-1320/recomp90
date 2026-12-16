import { useState } from 'react';
import { ScrollView, Share, View } from 'react-native';
import { AISLES, groceryList, useMenu, type Aisle } from '@/state/menu';
import { Card, Chip, ListRow, Loading, PageHeader, Screen, Sep, Tick, Title } from '@/ui/kit';

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const wd = (d: string) => WD[new Date(d + 'T12:00:00').getDay()];

/** Shopping list for the next 7 days, summed from the menu and grouped by aisle. */
export default function Grocery() {
  const { days } = useMenu();
  const [aisle, setAisle] = useState<Aisle | 'All'>('All');
  const [got, setGot] = useState<string[]>([]);
  if (!days) return <Loading />;
  const items = groceryList(days);
  const aisles = AISLES.filter((a) => items.some((i) => i.aisle === a));
  const shown = items.filter((i) => aisle === 'All' || i.aisle === aisle);
  const range = days.length ? `${wd(days[0].date)}–${wd(days[days.length - 1].date)}` : '';
  const share = () => Share.share({ message: `Grocery list ${range}\n` + items.map((i) => `- ${i.name}: ${i.qty}`).join('\n') });

  return (
    <Screen header={<PageHeader action="Share" onAction={share} />}>
      <Title eyebrow={`For ${range} · from your menu`} title="Grocery list" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {(['All', ...aisles] as const).map((a) => (
          <Chip key={a} label={a} selected={aisle === a} onPress={() => setAisle(a)} />
        ))}
      </ScrollView>
      <Card pad={false}>
        {shown.map((i, k) => (
          <View key={i.name}>
            {k ? <Sep /> : null}
            <ListRow
              title={i.name}
              sub={`${i.qty} · for ${i.meals} meal${i.meals === 1 ? '' : 's'}`}
              chevron={false}
              onPress={() => setGot((g) => (g.includes(i.name) ? g.filter((x) => x !== i.name) : [...g, i.name]))}
              trail={<Tick on={got.includes(i.name)} />}
            />
          </View>
        ))}
      </Card>
    </Screen>
  );
}
