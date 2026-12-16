import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { gramsOf, macrosFor, portionText, similarFoods, SLOT_INFO, SLOT_ROLE, PANEER_GUARDRAIL, type Food, type MealSlot } from '@/engine';
import { today } from '@/data/repo';
import { applySwaps, clearMeal, findFood, getSwapPrefs, loadRecipes, logMeal, makeEntry, planEntries, recentFoods, sameAsPlan, setSwapPref, sumEntries, swapEntry, type FoodEntry } from '@/data/food';
import { useFoodDay } from '@/state/foodDay';
import { Btn, Card, Loading, PageHeader, Screen, Seg, Sep, Sheet, Stepper, T, Tag, Title } from '@/ui/kit';
import { AmountEditor, FoodPicker, Meter, stepFor } from '@/ui/food';
import { STATUS_UI } from '@/ui/FoodDay';
import { C, F } from '@/ui/theme';

type When = 'once' | 'today' | 'always';

/** What a food does in a meal, for the swap sheet header. */
function roleLine(f: Food): string {
  const m = macrosFor(f, 100);
  if (f.k && m.carbs > 15) return `${f.name} gives quick carbs and potassium. These do the same job.`;
  if (m.protein >= 10) return `${f.name} is a protein source. These match its protein.`;
  if (m.carbs >= 20) return `${f.name} gives carbs for energy. These do the same job.`;
  return `These are close on calories, protein and carbs.`;
}

/** Meal detail: each item with a portion stepper, swap for similar, log. */
export default function MealScreen() {
  const p = useLocalSearchParams<{ date?: string; slot: MealSlot }>();
  const date = p.date ?? today();
  const slot = p.slot;
  const { db, engine, data, reload, built } = useFoodDay(date);
  const [draft, setDraft] = useState<FoodEntry[] | null>(null);
  const [basePlan, setBasePlan] = useState<FoodEntry[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const [swapFor, setSwapFor] = useState<number | null>(null);
  const [swapPick, setSwapPick] = useState<string | null>(null);
  const [when, setWhen] = useState<When>('today');
  const [adding, setAdding] = useState(false);
  const [recipes, setRecipes] = useState<Food[]>([]);
  const [recent, setRecent] = useState<{ food: Food; amount: number; unit: string }[]>([]);
  const [busy, setBusy] = useState(false);

  const meal = built?.plan.meals.find((m) => m.slot === slot);
  const logged = data?.logs.find((l) => l.slot === slot);

  useEffect(() => {
    if (!data || !meal || draft) return;
    (async () => {
      const prefs = await getSwapPrefs(db);
      const plan = applySwaps(planEntries(date, meal), prefs);
      setBasePlan(plan);
      const saved = data.entries.filter((e) => e.slot === slot);
      setDraft(saved.length ? saved : plan);
      setRecipes(await loadRecipes(db));
      setRecent((await recentFoods(db)).map((r) => ({ ...r, food: findFood(r.id)! })).filter((r) => !!r.food));
    })();
  }, [data, meal, draft, db, date, slot]);

  if (!meal || !draft || !built) return <Loading />;

  const total = sumEntries(draft);
  const planTotal = sumEntries(basePlan);
  const setItem = (i: number, e: FoodEntry | null) => setDraft(e ? draft.map((x, j) => (j === i ? e : x)) : draft.filter((_, j) => j !== i));

  const save = async (status: 'planned' | 'partial' | 'skipped', entries = draft) => {
    setBusy(true);
    try {
      const st = status === 'planned' && !sameAsPlan(entries, basePlan) ? 'partial' : status;
      await logMeal(db, date, slot, entries, st, meal.item.id);
      await reload();
      await engine.refresh();
      router.back();
    } finally {
      setBusy(false);
    }
  };

  const ateLess = () =>
    setDraft(
      draft.map((e) => {
        const f = findFood(e.foodId);
        if (!f) return { ...e, kcal: e.kcal / 2, protein: e.protein / 2 };
        const step = stepFor(e.unit);
        return makeEntry(date, slot, f, Math.max(step, Math.round(e.amount / 2 / step) * step), e.unit, e.kind);
      }),
    );

  const sw = swapFor != null ? draft[swapFor] : null;
  const swFood = sw ? findFood(sw.foodId) : null;
  const swMacros = sw && swFood ? macrosFor(swFood, gramsOf(swFood, sw.amount, sw.unit)) : null;
  const options = sw && swFood ? similarFoods(swFood, gramsOf(swFood, sw.amount, sw.unit)) : [];
  const picked = options.find((o) => o.food.id === swapPick);

  const doSwap = async () => {
    if (swapFor == null || !sw || !picked) return;
    setItem(swapFor, swapEntry(sw, picked.food));
    if (when === 'always') await setSwapPref(db, sw.foodId, picked.food.id);
    setSwapFor(null);
    setSwapPick(null);
  };

  return (
    <Screen
      header={<PageHeader action={logged ? 'Clear' : undefined} onAction={async () => { await clearMeal(db, date, slot); await reload(); await engine.refresh(); router.back(); }} />}
      footer={
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Btn kind="secondary" title="Ate less" onPress={ateLess} />
          <Btn kind="secondary" title="Skipped" disabled={busy} onPress={() => save('skipped', [])} />
          <Btn grow title="Log meal" disabled={busy || draft.length === 0} onPress={() => save('planned')} />
        </View>
      }>
      <Title eyebrow={SLOT_INFO[slot].time} title={SLOT_INFO[slot].label} sub={SLOT_ROLE[slot]} />
      {logged ? <Tag text={`${STATUS_UI[logged.status].label}. Edit and log again to change it.`} color={STATUS_UI[logged.status].color} /> : null}
      <Card>
        <Meter label="Protein" value={total.protein} target={Math.round(planTotal.protein || meal.protein)} unit="g" color={C.accent} />
        <Meter label="Calories" value={total.kcal} target={Math.round(planTotal.kcal || meal.kcal)} unit="kcal" color={C.violet} overColor={C.orange} />
        {meal.note ? <T k="small" color={C.yellow}>{meal.note}</T> : null}
        {meal.item.paneer ? <T k="muted">{PANEER_GUARDRAIL}</T> : null}
      </Card>
      <Card pad={false}>
        {draft.length === 0 ? (
          <View style={{ padding: 20 }}>
            <T k="muted">No items. Add what you ate.</T>
          </View>
        ) : null}
        {draft.map((e, i) => {
          const f = findFood(e.foodId);
          return (
            <View key={`${e.foodId}-${i}`}>
              {i ? <Sep /> : null}
              <View style={{ paddingHorizontal: 20, paddingVertical: 14, gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Pressable style={{ flex: 1 }} onPress={() => setOpen(open === i ? null : i)}>
                    <Text style={{ color: C.text, fontFamily: F.semi, fontSize: 15 }}>{e.name}</Text>
                    <Text style={{ color: C.muted, fontFamily: F.body, fontSize: 13 }}>
                      {f ? `${portionText(f, e.amount, e.unit)} · ` : ''}
                      {Math.round(e.kcal)} kcal · {Math.round(e.protein)} g protein
                    </Text>
                  </Pressable>
                  {f ? <Stepper value={e.amount} step={stepFor(e.unit)} min={stepFor(e.unit)} onChange={(v) => setItem(i, makeEntry(date, slot, f, v, e.unit, e.kind))} /> : null}
                </View>
                {f && open === i ? <AmountEditor food={f} amount={e.amount} unit={e.unit} onChange={(a, u) => setItem(i, makeEntry(date, slot, f, a, u, e.kind))} /> : null}
                <View style={{ flexDirection: 'row', gap: 16 }}>
                  {f ? (
                    <Pressable hitSlop={8} onPress={() => { setSwapFor(i); setSwapPick(null); setWhen('today'); }}>
                      <Text style={{ color: C.accent, fontFamily: F.medium, fontSize: 13 }}>Swap for similar</Text>
                    </Pressable>
                  ) : null}
                  <Pressable hitSlop={8} onPress={() => setItem(i, null)}>
                    <Text style={{ color: C.muted, fontFamily: F.medium, fontSize: 13 }}>Remove</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          );
        })}
      </Card>
      <Btn kind="secondary" icon="plus" title="Add an item to this meal" onPress={() => setAdding(true)} />
      {!sameAsPlan(draft, basePlan) ? <Btn kind="ghost" title="Reset to plan" onPress={() => setDraft(basePlan)} /> : null}

      <Sheet visible={sw != null && !!swFood} onClose={() => setSwapFor(null)} title={swFood ? `Swap ${swFood.name.toLowerCase()}` : ''} sub={swFood ? roleLine(swFood) : ''} footer={<Btn title={picked ? `Swap to ${picked.food.name.toLowerCase()}` : 'Pick a food'} disabled={!picked} onPress={doSwap} />}>
        {swMacros ? (
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <Tag text={`Carbs ${Math.round(swMacros.carbs)} g`} color={C.soft} />
            <Tag text={`Protein ${Math.round(swMacros.protein)} g`} color={C.accent} />
            {swFood?.k ? <Tag text={`Potassium ${Math.round((swFood.k * gramsOf(swFood, sw!.amount, sw!.unit)) / 100)} mg`} color={C.blue} /> : null}
            <Tag text={`${Math.round(swMacros.kcal)} kcal`} color={C.violet} />
          </View>
        ) : null}
        {options.map((o) => {
          const e = swapEntry(sw!, o.food);
          const k = o.food.k ? ` · potassium ${Math.round((o.food.k * e.grams) / 100)} mg` : '';
          const pick = swapPick === o.food.id;
          return (
            <Pressable key={o.food.id} onPress={() => setSwapPick(o.food.id)} style={[{ padding: 14, borderRadius: 18, borderWidth: 1, borderColor: C.glassBorder, backgroundColor: 'rgba(255,255,255,0.04)', flexDirection: 'row', alignItems: 'center', gap: 10 }, pick && { borderColor: C.accent, backgroundColor: 'rgba(94,234,212,0.08)' }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.text, fontFamily: F.semi, fontSize: 15 }}>
                  {o.food.name} <Text style={{ color: C.muted, fontFamily: F.body }}>· {portionText(o.food, e.amount, e.unit)}</Text>
                </Text>
                <Text style={{ color: C.muted, fontFamily: F.body, fontSize: 13 }}>
                  {Math.round(e.protein)} g protein · {Math.round(e.carbs)} g carbs{k}
                </Text>
              </View>
              <Text style={{ color: C.text, fontFamily: F.head, fontSize: 15 }}>{Math.round(e.kcal)} kcal</Text>
            </Pressable>
          );
        })}
        <Seg
          value={when}
          onChange={setWhen}
          options={[
            { value: 'once', label: 'Only today' },
            { value: 'today', label: 'Today' },
            { value: 'always', label: 'Always' },
          ]}
        />
      </Sheet>

      <Sheet visible={adding} onClose={() => setAdding(false)} title="Add an item">
        <FoodPicker
          mode={built.mode}
          recipes={recipes}
          recent={recent}
          onPick={(food, amount, unit) => {
            setDraft([...draft, makeEntry(date, slot, food, amount ?? food.amount, unit ?? food.units[0].id, 'add')]);
            setOpen(draft.length);
            setAdding(false);
          }}
        />
      </Sheet>
    </Screen>
  );
}
