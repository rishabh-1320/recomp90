import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SLOT_INFO, SLOT_ORDER, type Food } from '@/engine';
import { today } from '@/data/repo';
import { addToMeal, findFood, loadRecipes, makeEntry, recentFoods, sumEntries, type FoodEntry, type Slot } from '@/data/food';
import { useFoodDay } from '@/state/foodDay';
import { Btn, Card, Chip, Loading, Row, Screen, T } from '@/ui/kit';
import { AmountEditor, FoodPicker, MacroLine } from '@/ui/food';
import { itemsText, slotMinutes } from '@/ui/FoodDay';
import { S } from '@/ui/theme';

const SLOT_NAME = (s: Slot) => (s === 'extra' ? 'Extra / snack' : SLOT_INFO[s].label);

function defaultSlot(): Slot {
  const d = new Date();
  const now = d.getHours() * 60 + d.getMinutes();
  let best: Slot = 'extra';
  for (const s of SLOT_ORDER) if (slotMinutes(SLOT_INFO[s].time) <= now + 45) best = s;
  return best;
}

export default function AddFoodScreen() {
  const p = useLocalSearchParams<{ date?: string; slot?: Slot }>();
  const date = p.date ?? today();
  const { db, engine, built, reload } = useFoodDay(date);
  const [slot, setSlot] = useState<Slot>(p.slot ?? defaultSlot);
  const [pick, setPick] = useState<{ food: Food; amount: number; unit: string } | null>(null);
  const [staged, setStaged] = useState<FoodEntry[]>([]);
  const [recipes, setRecipes] = useState<Food[]>([]);
  const [recent, setRecent] = useState<{ food: Food; amount: number; unit: string }[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      setRecipes(await loadRecipes(db));
      setRecent((await recentFoods(db)).map((r) => ({ ...r, food: findFood(r.id)! })).filter((r) => !!r.food));
    })();
  }, [db]);

  if (!built) return <Loading />;

  const stage = () => {
    if (!pick) return;
    setStaged([...staged, makeEntry(date, slot, pick.food, pick.amount, pick.unit, 'add')]);
    setPick(null);
  };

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

  const count = staged.length + (pick ? 1 : 0);
  const total = sumEntries(pick ? [...staged, makeEntry(date, slot, pick.food, pick.amount, pick.unit)] : staged);

  return (
    <Screen
      edges={['bottom']}
      footer={<Btn title={count ? `Save to ${SLOT_NAME(slot).toLowerCase()} · ${Math.round(total.kcal)} kcal` : 'Pick a food'} disabled={busy || !count} onPress={save} />}>
      <View>
        <T k="label">Meal</T>
        <Row style={{ flexWrap: 'wrap', marginTop: S.xs }} gap={S.xs}>
          {[...SLOT_ORDER, 'extra' as const].map((s) => (
            <Chip key={s} label={SLOT_NAME(s)} selected={slot === s} onPress={() => setSlot(s)} />
          ))}
        </Row>
      </View>

      {staged.length ? (
        <Card>
          <T k="label">Added to {SLOT_NAME(slot).toLowerCase()}</T>
          {staged.map((e, i) => (
            <Row key={i} style={{ justifyContent: 'space-between' }}>
              <T k="small" style={{ flex: 1 }}>{itemsText([e])}</T>
              <T k="muted">{Math.round(e.kcal)} kcal</T>
              <Btn small kind="ghost" title="Remove" onPress={() => setStaged(staged.filter((_, j) => j !== i))} />
            </Row>
          ))}
        </Card>
      ) : null}

      {pick ? (
        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <T k="h3" style={{ flex: 1 }}>{pick.food.name}</T>
            <Btn small kind="ghost" title="Change" onPress={() => setPick(null)} />
          </Row>
          <AmountEditor food={pick.food} amount={pick.amount} unit={pick.unit} onChange={(amount, unit) => setPick({ ...pick, amount, unit })} />
          <Btn kind="secondary" title="+ Add another food" onPress={stage} />
        </Card>
      ) : (
        <FoodPicker mode={built.mode} recipes={recipes} recent={recent} onPick={(food, amount, unit) => setPick({ food, amount: amount ?? food.amount, unit: unit ?? food.units[0].id })} onNewRecipe={() => router.push('/food/recipe')} />
      )}

      {count ? (
        <Card>
          <T k="label">Total</T>
          <MacroLine m={total} />
        </Card>
      ) : null}
      {!pick ? <Btn small kind="ghost" title="Can't find it? Log a quick estimate" onPress={() => router.push({ pathname: '/food/out', params: { date } })} /> : null}
    </Screen>
  );
}
