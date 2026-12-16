import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SLOT_INFO, SLOT_ORDER, macrosFor, gramsOf, unitOf, type Food } from '@/engine';
import { today } from '@/data/repo';
import { addToMeal, findFood, loadRecipes, makeEntry, recentFoods, sumEntries, type FoodEntry, type Slot } from '@/data/food';
import { useFoodDay } from '@/state/foodDay';
import { Btn, Card, Field, Loading, Option, PageHeader, Screen, Sep, Sheet, Stepper, Title } from '@/ui/kit';
import { FoodPicker, MacroLine, UnitList, stepFor } from '@/ui/food';
import { itemsText, slotMinutes } from '@/ui/FoodDay';
import { C, F } from '@/ui/theme';

const SLOT_NAME = (s: Slot) => (s === 'extra' ? 'Extra snack' : SLOT_INFO[s].label);
const SLOT_FULL = (s: Slot) => (s === 'extra' ? 'Extra snack · any time' : `${SLOT_INFO[s].label} · ${SLOT_INFO[s].time}`);

function defaultSlot(): Slot {
  const d = new Date();
  const now = d.getHours() * 60 + d.getMinutes();
  let best: Slot = 'extra';
  for (const s of SLOT_ORDER) if (slotMinutes(SLOT_INFO[s].time) <= now + 45) best = s;
  return best;
}

/** Add food: dropdowns for meal, food, amount and unit; macros update live. */
export default function AddFoodScreen() {
  const p = useLocalSearchParams<{ date?: string; slot?: Slot }>();
  const date = p.date ?? today();
  const { db, engine, built, reload } = useFoodDay(date);
  const [slot, setSlot] = useState<Slot>(p.slot ?? defaultSlot);
  const [pick, setPick] = useState<{ food: Food; amount: number; unit: string } | null>(null);
  const [staged, setStaged] = useState<FoodEntry[]>([]);
  const [recipes, setRecipes] = useState<Food[]>([]);
  const [recent, setRecent] = useState<{ food: Food; amount: number; unit: string }[]>([]);
  const [sheet, setSheet] = useState<null | 'meal' | 'food' | 'unit'>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      setRecipes(await loadRecipes(db));
      setRecent((await recentFoods(db)).map((r) => ({ ...r, food: findFood(r.id)! })).filter((r) => !!r.food));
    })();
  }, [db]);

  if (!built) return <Loading />;

  const save = async () => {
    const all = pick ? [...staged, makeEntry(date, slot, pick.food, pick.amount, pick.unit, 'add')] : staged;
    if (!all.length) return;
    setBusy(true);
    try {
      const planned = slot === 'extra' ? null : (built.plan.meals.find((m) => m.slot === slot)?.item.id ?? null);
      await addToMeal(db, date, slot, all, planned);
      await reload();
      await engine.refresh();
      router.back();
    } finally {
      setBusy(false);
    }
  };

  const m = pick ? macrosFor(pick.food, gramsOf(pick.food, pick.amount, pick.unit)) : { kcal: 0, protein: 0, carbs: 0, fat: 0, fibre: 0 };
  const u = pick ? unitOf(pick.food, pick.unit) : null;
  const count = staged.length + (pick ? 1 : 0);

  return (
    <Screen header={<PageHeader close />} footer={<Btn title={`Save to ${SLOT_NAME(slot).toLowerCase()}`} disabled={busy || !count} onPress={save} />}>
      <Title eyebrow="Pick a meal, a food and how much" title="Add food" />
      <Card>
        <Field label="Meal" value={SLOT_FULL(slot)} onPress={() => setSheet('meal')} />
        <Field label="Food" value={pick?.food.name} placeholder="Search foods" onPress={() => setSheet('food')} />
        <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-end' }}>
          <View style={{ gap: 6 }}>
            <Text style={{ color: C.muted, fontSize: 13, fontFamily: F.medium }}>Amount</Text>
            <Stepper value={pick?.amount ?? 1} step={stepFor(pick?.unit ?? 'piece')} min={stepFor(pick?.unit ?? 'piece')} onChange={(v) => pick && setPick({ ...pick, amount: v })} />
          </View>
          <Field flex={1} label="Unit" value={u?.label} placeholder="Unit" onPress={() => pick && setSheet('unit')} />
        </View>
        <MacroLine m={m} />
      </Card>
      {staged.length ? (
        <Card title={`Added to ${SLOT_NAME(slot).toLowerCase()}`} pad={false}>
          {staged.map((e, i) => (
            <View key={i}>
              {i ? <Sep /> : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingVertical: 12 }}>
                <Text style={{ flex: 1, color: C.text, fontSize: 14, fontFamily: F.body }}>
                  {itemsText([e])} · {Math.round(e.kcal)} kcal
                </Text>
                <Pressable hitSlop={8} onPress={() => setStaged(staged.filter((_, j) => j !== i))}>
                  <Text style={{ color: C.red, fontSize: 13, fontFamily: F.medium }}>Remove</Text>
                </Pressable>
              </View>
            </View>
          ))}
        </Card>
      ) : null}
      <Btn
        kind="secondary"
        icon="plus"
        title="Add another food"
        disabled={!pick}
        onPress={() => {
          if (!pick) return;
          setStaged([...staged, makeEntry(date, slot, pick.food, pick.amount, pick.unit, 'add')]);
          setPick(null);
        }}
      />
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Btn grow kind="ghost" title="New recipe" onPress={() => router.push('/food/recipe')} />
        <Btn grow kind="ghost" title="Quick estimate" onPress={() => router.push({ pathname: '/food/out', params: { date } })} />
      </View>
      {count > 1 ? <MacroLine m={sumEntries(pick ? [...staged, makeEntry(date, slot, pick.food, pick.amount, pick.unit)] : staged)} /> : null}

      <Sheet visible={sheet === 'meal'} onClose={() => setSheet(null)} title="Meal">
        {[...SLOT_ORDER, 'extra' as const].map((s) => (
          <Option key={s} title={SLOT_NAME(s)} sub={s === 'extra' ? 'Any time' : SLOT_INFO[s].time} selected={slot === s} onPress={() => { setSlot(s); setSheet(null); }} />
        ))}
      </Sheet>
      <Sheet visible={sheet === 'food'} onClose={() => setSheet(null)} title="Food">
        <FoodPicker autoFocus mode={built.mode} recipes={recipes} recent={recent} onNewRecipe={() => { setSheet(null); router.push('/food/recipe'); }} onPick={(food, amount, unit) => { setPick({ food, amount: amount ?? food.amount, unit: unit ?? food.units[0].id }); setSheet(null); }} />
      </Sheet>
      <Sheet visible={sheet === 'unit' && !!pick} onClose={() => setSheet(null)} title="Unit">
        {pick ? (
          <UnitList
            food={pick.food}
            unit={pick.unit}
            onPick={(id) => {
              const from = unitOf(pick.food, pick.unit);
              const to = unitOf(pick.food, id);
              const step = stepFor(id);
              setPick({ ...pick, unit: id, amount: Math.max(step, Math.round((pick.amount * from.grams) / to.grams / step) * step) });
              setSheet(null);
            }}
          />
        ) : null}
      </Sheet>
    </Screen>
  );
}
