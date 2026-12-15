import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { addDays, weekStart, DIET_MODE_LABEL, type DietMode } from '@/engine';
import { getProfile, saveDayNutrition, saveProfile, today } from '@/data/repo';
import { useFoodDay } from '@/state/foodDay';
import { Btn, Card, Chip, Loading, Row, Screen, T } from '@/ui/kit';
import { C, S } from '@/ui/theme';

const MODE_SUB: Record<DietMode, string> = {
  eggetarian: 'Eggs, dairy, soya, whey. Your default.',
  veg: 'No eggs. Paneer, tofu, soya and curd for protein.',
  wholeFood: 'No protein powder. Real food only.',
  eatingOut: 'Lighter day so a restaurant meal fits.',
};

type Scope = 'today' | 'week' | 'always';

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
    <Screen edges={['bottom']} footer={<Btn title="Save" onPress={save} />}>
      <T k="label">Diet mode</T>
      <View style={{ gap: S.sm }}>
        {(Object.keys(DIET_MODE_LABEL) as DietMode[]).map((k) => (
          <Pressable key={k} accessibilityRole="button" accessibilityState={{ selected: m === k }} onPress={() => setMode(k)}>
            <Card style={m === k ? { borderColor: C.violet, borderWidth: 2 } : undefined}>
              <T k="h3">{DIET_MODE_LABEL[k]}</T>
              <T k="muted">{MODE_SUB[k]}</T>
            </Card>
          </Pressable>
        ))}
      </View>
      {m !== built.mode ? (
        <View style={{ gap: S.xs }}>
          <T k="label">For how long</T>
          <Row gap={S.xs}>
            <Chip label="Today" selected={scope === 'today'} onPress={() => setScope('today')} />
            <Chip label="This week" selected={scope === 'week'} onPress={() => setScope('week')} />
            <Chip label="Always" selected={scope === 'always'} onPress={() => setScope('always')} />
          </Row>
        </View>
      ) : null}
      {m !== 'eatingOut' ? (
        <Card>
          <T k="h3">Dinner out tonight?</T>
          <T k="muted">Lunch gets lighter so dinner has room.</T>
          <Row gap={S.xs}>
            <Chip label="No" selected={!out} onPress={() => setDinnerOut(false)} />
            <Chip label="Yes" selected={out} onPress={() => setDinnerOut(true)} />
          </Row>
        </Card>
      ) : null}
    </Screen>
  );
}
