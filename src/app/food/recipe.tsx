import { useCallback, useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { gramsOf, macrosFor, portionText, similarFoods, type Food } from '@/engine';
import { deleteRecipe, findFood, loadRecipes, recipeToFood, saveRecipe, sumEntries, type Recipe } from '@/data/food';
import { useEngine } from '@/state/engine';
import { Btn, Card, Chip, ListRow, PageHeader, Q, Screen, Seg, Sep, Sheet, Stepper, T, Title } from '@/ui/kit';
import { FoodPicker, stepFor } from '@/ui/food';
import { C, F } from '@/ui/theme';

const UNIT_LABELS = ['Katori (bowl)', 'Serving', 'Piece', 'Plate', 'Glass'];

function newRecipe(): Recipe {
  return { id: `r_${Date.now().toString(36)}`, name: '', ingredients: [], makes: 3, unitLabel: 'Katori (bowl)' };
}

const input = { color: C.text, fontFamily: F.semi, fontSize: 16, minHeight: 52, borderRadius: 18, paddingHorizontal: 16, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: C.pillBorder } as const;

/** My recipes and Create a recipe (Single food or Recipe). */
export default function RecipeScreen() {
  const db = useSQLiteContext();
  const { input: eng } = useEngine();
  const [list, setList] = useState<{ recipe: Recipe; food: Food }[]>([]);
  const [r, setR] = useState<Recipe | null>(null);
  const [kind, setKind] = useState<'single' | 'recipe'>('recipe');
  const [adding, setAdding] = useState(false);
  const [swapIdx, setSwapIdx] = useState<number | null>(null);

  const load = useCallback(async () => {
    await loadRecipes(db);
    const rows = await db.getAllAsync<{ data: string }>('SELECT data FROM recipes ORDER BY created_at DESC');
    const recipes = rows.map((x) => JSON.parse(x.data) as Recipe);
    setList(recipes.map((recipe) => ({ recipe, food: recipeToFood(recipe) })));
    if (!recipes.length) setR((cur) => cur ?? newRecipe());
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!r) {
    return (
      <Screen header={<PageHeader action="New" onAction={() => { setR(newRecipe()); setKind('recipe'); }} />}>
        <Title title="My recipes" sub="Save a home dish once, log it in one tap from My meals." />
        <Card pad={false}>
          {list.map(({ recipe, food }, i) => {
            const m = macrosFor(food, food.units[0].grams);
            return (
              <View key={recipe.id}>
                {i ? <Sep /> : null}
                <ListRow icon="pot" title={recipe.name} sub={`Per ${recipe.unitLabel.replace(/ \(.*\)/, '').toLowerCase()}: ${m.kcal} kcal · ${m.protein} g protein`} onPress={() => { setR(recipe); setKind(recipe.custom ? 'single' : 'recipe'); }} />
              </View>
            );
          })}
        </Card>
      </Screen>
    );
  }

  const ings = r.ingredients.map((i) => ({ ...i, food: findFood(i.foodId) })).filter((i): i is typeof i & { food: Food } => !!i.food);
  const total = sumEntries(ings.map((i) => macrosFor(i.food, gramsOf(i.food, i.amount, i.unit))));
  const per = r.custom ? r.custom : { kcal: total.kcal / r.makes, protein: total.protein / r.makes, carbs: total.carbs / r.makes, fat: total.fat / r.makes };
  const setIng = (idx: number, amount: number | null) => setR({ ...r, ingredients: amount == null ? r.ingredients.filter((_, j) => j !== idx) : r.ingredients.map((x, j) => (j === idx ? { ...x, amount } : x)) });
  const c = r.custom ?? { kcal: 200, protein: 10, carbs: 20, fat: 8, grams: 150 };
  const setC = (p: Partial<typeof c>) => setR({ ...r, custom: { ...c, ...p } });
  const unitShort = r.unitLabel.replace(/ \(.*\)/, '').toLowerCase();

  const save = async () => {
    if (!r.name.trim()) return Alert.alert('Name it', 'Give it a name, like "Mom\'s rajma".');
    const out: Recipe = kind === 'single' ? { ...r, name: r.name.trim(), ingredients: [], custom: c, makes: 1 } : { ...r, name: r.name.trim(), custom: undefined };
    if (kind === 'recipe' && !out.ingredients.length) return Alert.alert('Add ingredients', 'Add at least one ingredient.');
    await saveRecipe(db, out);
    if (list.length) {
      setR(null);
      await load();
    } else router.back();
  };

  const swapFood = swapIdx != null ? ings[swapIdx] : null;

  return (
    <Screen header={<PageHeader close onBack={() => (list.length ? setR(null) : router.back())} action={list.some((x) => x.recipe.id === r.id) ? 'Delete' : undefined} onAction={async () => { await deleteRecipe(db, r.id); setR(null); await load(); }} />} footer={<Btn title={kind === 'single' ? 'Save food' : 'Save recipe'} onPress={save} />}>
      <Title eyebrow="Save a home dish once, log it in one tap" title={kind === 'single' ? 'New food' : 'New recipe'} />
      <Seg
        value={kind}
        onChange={setKind}
        options={[
          { value: 'single', label: 'Single food' },
          { value: 'recipe', label: 'Recipe' },
        ]}
      />
      <View style={{ gap: 6 }}>
        <Text style={{ color: C.muted, fontSize: 13, fontFamily: F.medium }}>Name</Text>
        <TextInput value={r.name} onChangeText={(name) => setR({ ...r, name })} placeholder={kind === 'single' ? 'Protein bar' : 'Mom’s rajma'} placeholderTextColor={C.muted} style={input} />
      </View>
      {kind === 'single' ? (
        <Card title={`Per ${unitShort}`}>
          {(
            [
              ['kcal', 'Calories', 'kcal', 10],
              ['protein', 'Protein', 'g', 1],
              ['carbs', 'Carbs', 'g', 1],
              ['fat', 'Fat', 'g', 1],
              ['grams', 'Weight', 'g', 10],
            ] as const
          ).map(([k, label, unit, step]) => (
            <View key={k} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <T k="small">{label}</T>
              <Stepper value={c[k]} step={step} min={0} unit={unit} onChange={(v) => setC({ [k]: v })} />
            </View>
          ))}
        </Card>
      ) : (
        <Card pad={false}>
          {ings.length === 0 ? (
            <View style={{ padding: 20 }}>
              <T k="muted">Add what goes into the whole pot.</T>
            </View>
          ) : null}
          {ings.map((i, idx) => {
            const m = macrosFor(i.food, gramsOf(i.food, i.amount, i.unit));
            return (
              <View key={`${i.foodId}-${idx}`}>
                {idx ? <Sep /> : null}
                <View style={{ paddingHorizontal: 20, paddingVertical: 14, gap: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: C.text, fontFamily: F.semi, fontSize: 15 }}>{i.food.name}</Text>
                      <Text style={{ color: C.muted, fontFamily: F.body, fontSize: 13 }}>
                        {portionText(i.food, i.amount, i.unit)} · {m.kcal} kcal · {m.protein} g protein
                      </Text>
                    </View>
                    <Stepper value={i.amount} step={stepFor(i.unit)} min={0} onChange={(v) => setIng(idx, v <= 0 ? null : v)} />
                  </View>
                  <Pressable hitSlop={8} onPress={() => setSwapIdx(idx)}>
                    <Text style={{ color: C.accent, fontFamily: F.medium, fontSize: 13 }}>Swap for similar</Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
          <Sep />
          <View style={{ padding: 14 }}>
            <Btn kind="secondary" icon="plus" title="Add ingredient" onPress={() => setAdding(true)} />
          </View>
        </Card>
      )}
      <Card>
        {kind === 'recipe' ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Q>Makes</Q>
            <Stepper value={r.makes} step={1} min={1} onChange={(v) => setR({ ...r, makes: Math.max(1, Math.round(v)) })} />
          </View>
        ) : null}
        <Q>Unit</Q>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {UNIT_LABELS.map((u) => (
            <Chip key={u} label={u} selected={r.unitLabel === u} onPress={() => setR({ ...r, unitLabel: u })} />
          ))}
        </View>
        <T k="small" color={C.tealLight}>
          Per {unitShort}: {Math.round(per.kcal)} kcal · {Math.round(per.protein)} g protein
        </T>
      </Card>
      <Sheet visible={adding} onClose={() => setAdding(false)} title="Add ingredient">
        <FoodPicker autoFocus mode={eng?.profile.dietMode ?? 'eggetarian'} recipes={[]} recent={[]} onPick={(food) => { setR({ ...r, ingredients: [...r.ingredients, { foodId: food.id, amount: food.amount, unit: food.units[0].id }] }); setAdding(false); }} />
      </Sheet>
      <Sheet visible={!!swapFood} onClose={() => setSwapIdx(null)} title={swapFood ? `Swap ${swapFood.food.name.toLowerCase()}` : ''}>
        {swapFood
          ? similarFoods(swapFood.food, gramsOf(swapFood.food, swapFood.amount, swapFood.unit)).map((s) => (
              <ListRow key={s.food.id} title={s.food.name} sub={`${portionText(s.food, s.amount, s.unitId)} · ${s.macros.kcal} kcal · ${s.macros.protein} g protein`} onPress={() => { setR({ ...r, ingredients: r.ingredients.map((x, j) => (j === swapIdx ? { foodId: s.food.id, amount: s.amount, unit: s.unitId } : x)) }); setSwapIdx(null); }} />
            ))
          : null}
      </Sheet>
    </Screen>
  );
}
