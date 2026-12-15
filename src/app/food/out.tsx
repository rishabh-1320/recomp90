import { useState } from 'react';
import { Alert, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { CUISINES, FOOD_DB, OUT_SIZES, SLOT_INFO, type MealSlot } from '@/engine';
import { saveDayNutrition, today } from '@/data/repo';
import { addToMeal, makeEntry, type FoodEntry, type Slot } from '@/data/food';
import { useFoodDay } from '@/state/foodDay';
import { Btn, Card, Chip, Loading, Row, Screen, T } from '@/ui/kit';
import { FoodRow } from '@/ui/food';
import { C, S } from '@/ui/theme';

const SLOTS: Slot[] = ['lunch', 'snack', 'dinner', 'extra'];

export default function EatingOutScreen() {
  const p = useLocalSearchParams<{ date?: string }>();
  const date = p.date ?? today();
  const { db, engine, built, data, reload } = useFoodDay(date);
  const [cuisine, setCuisine] = useState(CUISINES[0].id);
  const [slot, setSlot] = useState<Slot>('dinner');
  const [size, setSize] = useState<(typeof OUT_SIZES)[number]['id']>('normal');
  const [busy, setBusy] = useState(false);

  if (!built || !data) return <Loading />;
  const c = CUISINES.find((x) => x.id === cuisine)!;
  const sz = OUT_SIZES.find((x) => x.id === size)!;
  const slotName = (s: Slot) => (s === 'extra' ? 'Extra' : SLOT_INFO[s as MealSlot].label);

  const add = async (entries: FoodEntry[], msg: string) => {
    setBusy(true);
    try {
      const planned = slot === 'extra' ? null : (built.plan.meals.find((m) => m.slot === slot)?.item.id ?? null);
      await addToMeal(db, date, slot, entries, planned);
      if (slot === 'dinner' && !data.dn.dinnerOut) await saveDayNutrition(db, date, { dinnerOut: true });
      await reload();
      await engine.refresh();
      Alert.alert('Logged', msg);
    } finally {
      setBusy(false);
    }
  };

  const estimate: FoodEntry = {
    date,
    slot,
    foodId: `estimate_${sz.id}`,
    name: `${c.label} meal, ${sz.label.toLowerCase()} (estimate)`,
    amount: 1,
    unit: 'serving',
    grams: 0,
    kcal: sz.kcal,
    protein: sz.protein,
    carbs: 0,
    fat: 0,
    fibre: 0,
    kind: 'estimate',
  };

  return (
    <Screen edges={['bottom']} footer={<Btn title={`Log estimate · ${sz.kcal} kcal to ${slotName(slot).toLowerCase()}`} disabled={busy} onPress={() => add([estimate], `${estimate.name} added.`).then(() => router.back())} />}>
      <View style={{ gap: S.xs }}>
        <T k="label">Which meal</T>
        <Row style={{ flexWrap: 'wrap' }} gap={S.xs}>
          {SLOTS.map((s) => (
            <Chip key={s} label={slotName(s)} selected={slot === s} onPress={() => setSlot(s)} />
          ))}
        </Row>
        {slot === 'dinner' && !data.dn.dinnerOut ? <T k="muted">Logging dinner out also trims lunch so the day stays on target.</T> : null}
      </View>

      <View style={{ gap: S.xs }}>
        <T k="label">Cuisine</T>
        <Row style={{ flexWrap: 'wrap' }} gap={S.xs}>
          {CUISINES.map((x) => (
            <Chip key={x.id} label={x.label} selected={cuisine === x.id} onPress={() => setCuisine(x.id)} />
          ))}
        </Row>
      </View>

      <Card accent={C.accent}>
        <T k="h3">Best picks</T>
        <T k="muted">{c.tip}</T>
        <View>
          {c.best.map((id) => FOOD_DB[id]).filter(Boolean).map((f) => (
            <FoodRow key={f.id} food={f} onPress={() => add([makeEntry(date, slot, f, f.amount, f.units[0].id)], `${f.name} added to ${slotName(slot).toLowerCase()}.`)} />
          ))}
        </View>
        <T k="label">Go easy on</T>
        <T k="muted">{c.easy.map((id) => FOOD_DB[id]?.name).filter(Boolean).join(', ')}</T>
      </Card>

      <Card>
        <T k="h3">Don&apos;t know what was in it?</T>
        <T k="muted">Pick a size. Estimates are fine: the 2-week review evens them out.</T>
        <Row style={{ flexWrap: 'wrap' }} gap={S.xs}>
          {OUT_SIZES.map((x) => (
            <Chip key={x.id} label={`${x.label} · ${x.range}`} selected={size === x.id} onPress={() => setSize(x.id)} />
          ))}
        </Row>
      </Card>
    </Screen>
  );
}
