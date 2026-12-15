import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { gramsOf, portionText, similarFoods, SLOT_INFO, SLOT_ROLE, PANEER_GUARDRAIL, type Food, type MealSlot } from '@/engine';
import { today } from '@/data/repo';
import { applySwaps, clearMeal, findFood, getSwapPrefs, loadRecipes, logMeal, makeEntry, planEntries, recentFoods, sameAsPlan, setSwapPref, sumEntries, swapEntry, type FoodEntry } from '@/data/food';
import { useFoodDay } from '@/state/foodDay';
import { Btn, Card, Chip, Loading, Row, Screen, Stepper, T } from '@/ui/kit';
import { AmountEditor, FoodPicker, MacroLine, stepFor } from '@/ui/food';
import { STATUS_UI } from '@/ui/FoodDay';
import { C, F, S } from '@/ui/theme';

export default function MealScreen() {
  const p = useLocalSearchParams<{ date?: string; slot: MealSlot }>();
  const date = p.date ?? today();
  const slot = p.slot;
  const { db, engine, data, reload, built } = useFoodDay(date);
  const [draft, setDraft] = useState<FoodEntry[] | null>(null);
  const [basePlan, setBasePlan] = useState<FoodEntry[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const [swapFor, setSwapFor] = useState<number | null>(null);
  const [always, setAlways] = useState(false);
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

  return (
    <Screen
      edges={['bottom']}
      footer={
        <View style={{ gap: S.sm }}>
          <Row>
            <Btn style={{ flex: 1 }} small kind="secondary" title="Ate less" onPress={ateLess} />
            <Btn style={{ flex: 1 }} small kind="secondary" title="Skipped" disabled={busy} onPress={() => save('skipped', [])} />
          </Row>
          <Btn title={`Log meal · ${Math.round(total.kcal)} kcal · ${Math.round(total.protein)} g protein`} disabled={busy || draft.length === 0} onPress={() => save('planned')} />
        </View>
      }>
      <Stack.Screen options={{ title: SLOT_INFO[slot].label }} />
      <View>
        <T k="label">
          {SLOT_INFO[slot].time} · {SLOT_ROLE[slot]}
        </T>
        <T k="h2">{meal.item.name}</T>
        {logged ? <T k="small" color={STATUS_UI[logged.status].color}>{STATUS_UI[logged.status].label}. Edit and log again to change it.</T> : null}
        {meal.note ? <T k="muted" color={C.orange}>{meal.note}</T> : null}
        {meal.item.paneer ? <T k="muted" color={C.yellow}>{PANEER_GUARDRAIL}</T> : null}
      </View>

      <Card>
        <MacroLine m={total} />
      </Card>

      <Card style={{ gap: 0, paddingVertical: S.sm }}>
        {draft.length === 0 ? <T k="muted">No items. Add what you ate.</T> : null}
        {draft.map((e, i) => {
          const f = findFood(e.foodId);
          return (
            <View key={`${e.foodId}-${i}`} style={{ paddingVertical: S.md, borderTopWidth: i ? 1 : 0, borderTopColor: C.border, gap: S.sm }}>
              <Pressable accessibilityRole="button" onPress={() => setOpen(open === i ? null : i)}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <View style={{ flex: 1 }}>
                    <T style={{ fontFamily: F.semi }}>{e.name}</T>
                    <T k="muted" style={{ fontSize: 13 }}>
                      {f ? portionText(f, e.amount, e.unit) : 'As planned'} · {Math.round(e.kcal)} kcal · {Math.round(e.protein * 10) / 10} g protein
                    </T>
                  </View>
                  {f && open !== i ? (
                    <Stepper value={e.amount} step={stepFor(e.unit)} min={stepFor(e.unit)} onChange={(v) => setItem(i, makeEntry(date, slot, f, v, e.unit, e.kind))} />
                  ) : null}
                </Row>
              </Pressable>
              {f && open === i ? (
                <>
                  <AmountEditor food={f} amount={e.amount} unit={e.unit} onChange={(a, u) => setItem(i, makeEntry(date, slot, f, a, u, e.kind))} />
                  <Row>
                    <Btn small kind="ghost" title="Done" onPress={() => setOpen(null)} />
                  </Row>
                </>
              ) : null}
              <Row gap={S.xs}>
                {f ? <Chip label={swapFor === i ? 'Close swap' : 'Swap for similar'} selected={swapFor === i} onPress={() => setSwapFor(swapFor === i ? null : i)} /> : null}
                <Chip label="Remove" onPress={() => setItem(i, null)} />
              </Row>
              {f && swapFor === i ? (
                <View style={{ gap: S.xs }}>
                  <T k="muted">Same calories, close on protein and carbs.</T>
                  <Row gap={S.xs}>
                    <Chip label="Only today" selected={!always} onPress={() => setAlways(false)} />
                    <Chip label="Always" selected={always} onPress={() => setAlways(true)} />
                  </Row>
                  {similarFoods(f, gramsOf(f, e.amount, e.unit)).map((s) => {
                    const sw = swapEntry(e, s.food);
                    return (
                      <Pressable
                        key={s.food.id}
                        accessibilityRole="button"
                        onPress={async () => {
                          setItem(i, sw);
                          if (always) await setSwapPref(db, e.foodId, s.food.id);
                          setSwapFor(null);
                        }}
                        style={({ pressed }) => ({ padding: S.sm, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.05)', opacity: pressed ? 0.6 : 1 })}>
                        <T>{s.food.name}</T>
                        <T k="muted" style={{ fontSize: 13 }}>
                          {portionText(s.food, sw.amount, sw.unit)} · {Math.round(sw.kcal)} kcal · {sw.protein} g protein · {sw.carbs} g carbs
                        </T>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
            </View>
          );
        })}
      </Card>

      {adding ? (
        <Card>
          <Row style={{ justifyContent: 'space-between' }}>
            <T k="label">Add an item</T>
            <Btn small kind="ghost" title="Close" onPress={() => setAdding(false)} />
          </Row>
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
        </Card>
      ) : (
        <Btn kind="ghost" title="+ Add an item" onPress={() => setAdding(true)} />
      )}

      {sameAsPlan(draft, basePlan) ? null : <Btn small kind="ghost" title="Reset to plan" onPress={() => setDraft(basePlan)} />}
      {logged ? (
        <Btn
          small
          kind="ghost"
          title="Remove this log"
          onPress={async () => {
            await clearMeal(db, date, slot);
            await reload();
            await engine.refresh();
            router.back();
          }}
        />
      ) : null}
    </Screen>
  );
}
