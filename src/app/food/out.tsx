import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { CUISINES, FOOD_DB, OUT_SIZES, SLOT_INFO, macrosFor, type MealSlot } from '@/engine';
import { saveDayNutrition, today } from '@/data/repo';
import { addToMeal, makeEntry, type FoodEntry, type Slot } from '@/data/food';
import { useFoodDay } from '@/state/foodDay';
import { Btn, Card, Field, Loading, Option, PageHeader, Screen, Seg, Sep, Sheet, Stat, T, Title } from '@/ui/kit';
import { FoodRow } from '@/ui/food';
import { C } from '@/ui/theme';

const SLOTS: Slot[] = ['lunch', 'snack', 'dinner', 'extra'];
const slotName = (s: Slot) => (s === 'extra' ? 'Extra' : SLOT_INFO[s as MealSlot].label);

/** Eating out: best picks by cuisine, a calorie range, log an estimate. */
export default function EatingOutScreen() {
  const p = useLocalSearchParams<{ date?: string }>();
  const date = p.date ?? today();
  const { db, engine, built, data, reload } = useFoodDay(date);
  const [cuisine, setCuisine] = useState(CUISINES[0].id);
  const [slot, setSlot] = useState<Slot>('dinner');
  const [size, setSize] = useState<(typeof OUT_SIZES)[number]['id']>('normal');
  const [picked, setPicked] = useState<string[]>([]);
  const [sheet, setSheet] = useState<null | 'place' | 'meal'>(null);
  const [busy, setBusy] = useState(false);

  if (!built || !data) return <Loading />;
  const c = CUISINES.find((x) => x.id === cuisine)!;
  const sz = OUT_SIZES.find((x) => x.id === size)!;
  const best = c.best.map((id) => FOOD_DB[id]).filter(Boolean);
  const easy = c.easy.map((id) => FOOD_DB[id]).filter(Boolean);
  const pickedFoods = picked.map((id) => FOOD_DB[id]).filter(Boolean);
  const pickedM = pickedFoods.reduce((a, f) => {
    const m = macrosFor(f, f.amount * f.units[0].grams);
    return { kcal: a.kcal + m.kcal, protein: a.protein + m.protein };
  }, { kcal: 0, protein: 0 });
  const lo = pickedFoods.length ? Math.round((pickedM.kcal * 1.1) / 50) * 50 : Number(sz.range.split('–')[0].replace(',', ''));
  const hi = pickedFoods.length ? Math.round((pickedM.kcal * 1.35) / 50) * 50 : Number(sz.range.split('–')[1].replace(',', ''));
  const protein = pickedFoods.length ? Math.round(pickedM.protein) : sz.protein;

  const log = async () => {
    setBusy(true);
    try {
      const entries: FoodEntry[] = pickedFoods.length
        ? pickedFoods.map((f) => {
            const e = makeEntry(date, slot, f, f.amount, f.units[0].id);
            return { ...e, kcal: e.kcal * 1.2, kind: 'estimate' as const };
          })
        : [{ date, slot, foodId: `estimate_${sz.id}`, name: `${c.label} meal, ${sz.label.toLowerCase()} (estimate)`, amount: 1, unit: 'serving', grams: 0, kcal: sz.kcal, protein: sz.protein, carbs: 0, fat: 0, fibre: 0, kind: 'estimate' }];
      const planned = slot === 'extra' ? null : (built.plan.meals.find((m) => m.slot === slot)?.item.id ?? null);
      await addToMeal(db, date, slot, entries, planned);
      if (slot === 'dinner' && !data.dn.dinnerOut) await saveDayNutrition(db, date, { dinnerOut: true });
      await reload();
      await engine.refresh();
      router.back();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen header={<PageHeader close />} footer={<Btn title="Log estimate" disabled={busy} onPress={log} />}>
      <Title eyebrow={slotName(slot)} title="Eating out" sub="Pick smart, log a rough estimate" />
      <Field label="What kind of place?" value={c.label} onPress={() => setSheet('place')} />
      <Field label="Which meal" value={slotName(slot)} onPress={() => setSheet('meal')} />
      <Card title="Best picks for you" pad={false}>
        <View style={{ paddingHorizontal: 20 }}>
          {best.map((f, i) => {
            const on = picked.includes(f.id);
            const m = macrosFor(f, f.amount * f.units[0].grams);
            return (
              <View key={f.id}>
                {i ? <Sep /> : null}
                <FoodRow food={f} sub={`${m.protein} g protein · ~${Math.round(m.kcal * 1.2)} kcal`} right={on ? '✓' : '+'} onPress={() => setPicked(on ? picked.filter((x) => x !== f.id) : [...picked, f.id])} />
              </View>
            );
          })}
        </View>
        <View style={{ paddingHorizontal: 20, paddingBottom: 14, gap: 4 }}>
          <T k="muted">{c.tip}</T>
          {easy.length ? <T k="small" color={C.orange}>Go easy on: {easy.map((f) => f.name).join(', ')}</T> : null}
        </View>
      </Card>
      {!pickedFoods.length ? (
        <Card title="Don’t know what was in it?">
          <Seg value={size} onChange={setSize} options={OUT_SIZES.map((x) => ({ value: x.id, label: x.label }))} />
        </Card>
      ) : null}
      <Card title="Estimate">
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Stat label="Calories" value={`${lo.toLocaleString('en-IN')}–${hi.toLocaleString('en-IN')}`} unit="kcal" color={C.violet} />
          <Stat label="Protein" value={`~${protein}`} unit="g" color={C.accent} />
        </View>
        <T k="muted">Restaurant food varies. The 2-week review evens it out.</T>
      </Card>
      <Sheet visible={sheet === 'place'} onClose={() => setSheet(null)} title="What kind of place?">
        {CUISINES.map((x) => (
          <Option key={x.id} title={x.label} selected={cuisine === x.id} onPress={() => { setCuisine(x.id); setPicked([]); setSheet(null); }} />
        ))}
      </Sheet>
      <Sheet visible={sheet === 'meal'} onClose={() => setSheet(null)} title="Which meal">
        {SLOTS.map((s) => (
          <Option key={s} title={slotName(s)} selected={slot === s} onPress={() => { setSlot(s); setSheet(null); }} />
        ))}
        <T k="muted">Logging dinner out also trims lunch so the day stays on target.</T>
      </Sheet>
    </Screen>
  );
}
