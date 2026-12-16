import { View } from 'react-native';
import { router } from 'expo-router';
import { SLOT_INFO } from '@/engine';
import { getProfile, saveProfile, today } from '@/data/repo';
import { ROTATED, useMenu } from '@/state/menu';
import { Btn, Card, Loading, PageHeader, Screen, T, Tag, Title } from '@/ui/kit';
import { C } from '@/ui/theme';

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const wd = (d: string) => WD[new Date(d + 'T12:00:00').getDay()];

/** This week's menu: rotating breakfasts, lunches and dinners. Shuffle moves the rotation. */
export default function WeeklyMenu() {
  const { db, engine, days } = useMenu();
  if (!days) return <Loading />;
  const shuffle = async () => {
    const p = await getProfile(db);
    await saveProfile(db, { ...p, menuSeed: (p.menuSeed ?? 0) + 1 });
    await engine.refresh();
  };
  return (
    <Screen
      header={<PageHeader action="Shuffle" onAction={shuffle} />}
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Btn grow kind="secondary" icon="cart" title="Grocery list" onPress={() => router.push('/food/grocery')} />
          <Btn grow icon="pot" title="Meal prep" onPress={() => router.push('/food/prep')} />
        </View>
      }>
      <Title eyebrow="Rotates so you don't get bored" title="This week's menu" />
      {days.map((d) => (
        <Card key={d.date} accent={d.date === today() ? C.accent : undefined}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <T k="h3">{`${wd(d.date)} · ${d.kind}`}</T>
            {d.date === today() ? <Tag text="Today" /> : null}
          </View>
          {d.plan.meals
            .filter((m) => ROTATED.includes(m.slot))
            .map((m) => (
              <T key={m.slot} k="small" color={C.soft}>
                <T k="small" color={C.muted}>{`${SLOT_INFO[m.slot].label}: `}</T>
                {m.item.name}
              </T>
            ))}
        </Card>
      ))}
    </Screen>
  );
}
