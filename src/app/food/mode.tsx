import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { addDays, weekStart, DIET_MODE_LABEL, type DietMode } from '@/engine';
import { getProfile, saveDayNutrition, saveProfile, today } from '@/data/repo';
import { useFoodDay } from '@/state/foodDay';
import { Btn, Card, Chip, Loading, Option, PageHeader, Q, Screen, Seg, T, Title } from '@/ui/kit';
import { weekdayLong } from '@/ui/format';

const MODE_SUB: Record<DietMode, string> = {
  eggetarian: 'Eggs, dairy, veg · your default',
  veg: 'No eggs · more paneer, soy, dal',
  wholeFood: 'No protein powder · protein from meals',
  eatingOut: 'Today only · best picks and estimates',
};

type Scope = 'today' | 'week' | 'always';

/** Diet mode: Egg, Veg, No whey, Eating out. Apply to today, the week or always. */
export default function DietModeScreen() {
  const p = useLocalSearchParams<{ date?: string }>();
  const date = p.date ?? today();
  const { db, engine, data, built, reload } = useFoodDay(date);
  const [mode, setMode] = useState<DietMode | null>(null);
  const [scope, setScope] = useState<Scope>('today');
  const [dinnerOut, setDinnerOut] = useState<boolean | null>(null);

  if (!data || !built) return <Loading />;
  const m = mode ?? built.mode;
  const out = dinnerOut ?? !!data.dn.dinnerOut;

  const save = async () => {
    const changed = m !== built.mode;
    if (changed && scope === 'always') {
      const prof = await getProfile(db);
      await saveProfile(db, { ...prof, dietMode: m });
      await saveDayNutrition(db, date, { mode: undefined, choices: {}, dinnerOut: out });
    } else if (changed && scope === 'week') {
      const mon = weekStart(date);
      for (let i = 0; i < 7; i++) {
        const d = addDays(mon, i);
        if (d >= date) await saveDayNutrition(db, d, { mode: m, choices: {} });
      }
      await saveDayNutrition(db, date, { dinnerOut: out });
    } else {
      await saveDayNutrition(db, date, changed ? { mode: m, choices: {}, dinnerOut: out } : { dinnerOut: out });
    }
    await reload();
    await engine.refresh();
    router.back();
  };

  return (
    <Screen header={<PageHeader close over={`${weekdayLong(date)} · ${built.dayKind} day`} />} footer={<Btn title="Save" onPress={save} />}>
      <Title eyebrow={DIET_MODE_LABEL[built.mode]} title="How are you eating?" />
      <View style={{ gap: 10 }}>
        {(Object.keys(DIET_MODE_LABEL) as DietMode[]).map((k) => (
          <Option key={k} title={DIET_MODE_LABEL[k]} sub={MODE_SUB[k]} selected={m === k} onPress={() => setMode(k)} />
        ))}
      </View>
      <Q>Apply to</Q>
      <Seg
        value={scope}
        onChange={setScope}
        options={[
          { value: 'today', label: 'Today' },
          { value: 'week', label: 'Week' },
          { value: 'always', label: 'Always' },
        ]}
      />
      <T k="muted">Meals and swaps change. Your protein target stays {built.plan.proteinTarget} g.</T>
      {m !== 'eatingOut' ? (
        <Card>
          <Q sub="Lunch gets lighter so dinner has room.">Dinner out tonight?</Q>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Chip label="No" selected={!out} onPress={() => setDinnerOut(false)} />
            <Chip label="Yes" selected={out} onPress={() => setDinnerOut(true)} />
          </View>
        </Card>
      ) : null}
    </Screen>
  );
}
