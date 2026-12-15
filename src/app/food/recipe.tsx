import { useCallback, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { gramsOf, macrosFor, portionText, type Food } from '@/engine';
import { deleteRecipe, findFood, loadRecipes, recipeToFood, saveRecipe, sumEntries, type Recipe } from '@/data/food';
import { useEngine } from '@/state/engine';
import { Btn, Card, Chip, Row, Screen, Stepper, T } from '@/ui/kit';
import { FoodPicker, MacroLine, SearchBox, stepFor } from '@/ui/food';
import { C, F, S } from '@/ui/theme';

const UNIT_LABELS = ['Serving', 'Bowl', 'Piece', 'Plate', 'Glass'];

function newRecipe(): Recipe {
  return { id: `r_${Date.now().toString(36)}`, name: '', ingredients: [], makes: 1, unitLabel: 'Serving' };
}

export default function RecipeScreen() {
  const db = useSQLiteContext();
  const { input } = useEngine();
  const [list, setList] = useState<{ recipe: Recipe; food: Food }[]>([]);
  const [r, setR] = useState<Recipe | null>(null);
  const [adding, setAdding] = useState(false);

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
      <Screen edges={['bottom']} footer={<Btn title="+ New recipe" onPress={() => setR(newRecipe())} />}>
        <T k="muted">Save a dish you make often. Then log it from My meals in one tap.</T>
        <Card style={{ gap: 0, paddingVertical: S.sm }}>
          {list.map(({ recipe, food }, i) => {
            const m = macrosFor(food, food.units[0].grams);
            return (
              <Pressable key={recipe.id} accessibilityRole="button" onPress={() => setR(recipe)} style={({ pressed }) => ({ paddingVertical: S.md, borderTopWidth: i ? 1 : 0, borderTopColor: C.border, opacity: pressed ? 0.6 : 1 })}>
                <T style={{ fontFamily: F.semi }}>{recipe.name}</T>
                <T k="muted" style={{ fontSize: 13 }}>
                  1 {recipe.unitLabel.toLowerCase()} · {m.kcal} kcal · {m.protein} g protein · {recipe.ingredients.length} ingredients
                </T>
              </Pressable>
            );
          })}
        </Card>
      </Screen>
    );
  }

  const ings = r.ingredients.map((i) => ({ ...i, food: findFood(i.foodId) })).filter((i): i is typeof i & { food: Food } => !!i.food);
  const total = sumEntries(ings.map((i) => macrosFor(i.food, gramsOf(i.food, i.amount, i.unit))));
  const per = { kcal: total.kcal / r.makes, protein: total.protein / r.makes, carbs: total.carbs / r.makes, fat: total.fat / r.makes, fibre: total.fibre / r.makes };
  const setIng = (idx: number, amount: number | null) =>
    setR({ ...r, ingredients: amount == null ? r.ingredients.filter((_, j) => j !== idx) : r.ingredients.map((x, j) => (j === idx ? { ...x, amount } : x)) });

  const save = async () => {
    if (!r.name.trim()) return Alert.alert('Name it', 'Give the recipe a name, like "Mom\'s rajma".');
    if (!r.ingredients.length) return Alert.alert('Add ingredients', 'Add at least one ingredient.');
    await saveRecipe(db, { ...r, name: r.name.trim() });
    if (list.length) {
      setR(null);
      await load();
    } else router.back();
  };

  return (
    <Screen edges={['bottom']} footer={<Btn title="Save recipe" onPress={save} />}>
      <SearchBox value={r.name} onChange={(name) => setR({ ...r, name })} placeholder="Recipe name, e.g. Rajma chawal" />

      <Card>
        <T k="label">Ingredients (whole batch)</T>
        {ings.length === 0 ? <T k="muted">Add what goes into the whole pot.</T> : null}
        {ings.map((i, idx) => (
          <Row key={`${i.foodId}-${idx}`} style={{ justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <T>{i.food.name}</T>
              <T k="muted" style={{ fontSize: 13 }}>
                {portionText(i.food, i.amount, i.unit)} · {macrosFor(i.food, gramsOf(i.food, i.amount, i.unit)).kcal} kcal
              </T>
            </View>
            <Stepper value={i.amount} step={stepFor(i.unit)} min={0} onChange={(v) => setIng(idx, v <= 0 ? null : v)} />
          </Row>
        ))}
        {adding ? (
          <>
            <FoodPicker
              mode={input?.profile.dietMode ?? 'eggetarian'}
              recipes={[]}
              recent={[]}
              onPick={(food) => {
                setR({ ...r, ingredients: [...r.ingredients, { foodId: food.id, amount: food.amount, unit: food.units[0].id }] });
                setAdding(false);
              }}
            />
            <Btn small kind="ghost" title="Close" onPress={() => setAdding(false)} />
          </>
        ) : (
          <Btn kind="secondary" title="+ Add ingredient" onPress={() => setAdding(true)} />
        )}
      </Card>

      <Card>
        <T k="label">Makes</T>
        <Row>
          <Stepper value={r.makes} step={1} min={1} onChange={(v) => setR({ ...r, makes: Math.max(1, Math.round(v)) })} />
          <T k="muted">{r.unitLabel.toLowerCase()}s</T>
        </Row>
        <Row style={{ flexWrap: 'wrap' }} gap={S.xs}>
          {UNIT_LABELS.map((u) => (
            <Chip key={u} label={u} selected={r.unitLabel === u} onPress={() => setR({ ...r, unitLabel: u })} />
          ))}
        </Row>
        <T k="label">Per {r.unitLabel.toLowerCase()}</T>
        <MacroLine m={per} big />
      </Card>

      {list.some((x) => x.recipe.id === r.id) ? (
        <Btn
          small
          kind="ghost"
          title="Delete recipe"
          onPress={async () => {
            await deleteRecipe(db, r.id);
            setR(null);
            await load();
          }}
        />
      ) : null}
      {list.length ? <Btn small kind="ghost" title="Back to my recipes" onPress={() => setR(null)} /> : null}
    </Screen>
  );
}
