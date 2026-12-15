import { useMemo, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { allowedFood, macrosFor, gramsOf, portionText, searchFoods, unitOf, FOOD_LIST, type DietMode, type Food, type Macros } from '@/engine';
import { Chip, Row, Stepper, T } from './kit';
import { C, F, S } from './theme';

/** Labelled meter: "Protein 118 / 155 g · 37 g to go". */
export function Meter({ label, value, target, unit, color, overColor }: { label: string; value: number; target: number; unit: string; color: string; overColor?: string }) {
  const pct = Math.min(1, target > 0 ? value / target : 0);
  const left = Math.round(target - value);
  const over = left < 0;
  return (
    <View style={{ gap: 6 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T k="small" style={{ fontFamily: F.semi }}>{label}</T>
        <T k="small" style={{ fontFamily: F.head }}>
          {Math.round(value)}
          <T k="small" color={C.muted}> / {target} {unit}</T>
        </T>
      </Row>
      <View style={{ height: 10, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 5, overflow: 'hidden' }}>
        <View style={{ width: `${pct * 100}%`, height: 10, borderRadius: 5, backgroundColor: over && overColor ? overColor : color }} />
      </View>
      <T k="muted" style={{ fontSize: 13 }}>{over ? `${-left} ${unit} over` : left === 0 ? 'On target' : `${left} ${unit} to go`}</T>
    </View>
  );
}

export function MacroLine({ m, big }: { m: Macros; big?: boolean }) {
  const cell = (label: string, v: string, color: string) => (
    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <T style={{ fontFamily: F.head, fontSize: big ? 22 : 16 }} color={color}>{v}</T>
      <T k="muted" style={{ fontSize: 13 }}>{label}</T>
    </View>
  );
  return (
    <Row gap={S.xs}>
      {cell('Calories', String(Math.round(m.kcal)), C.violet)}
      {cell('Protein', `${Math.round(m.protein)} g`, C.accent)}
      {cell('Carbs', `${Math.round(m.carbs)} g`, C.text)}
      {cell('Fat', `${Math.round(m.fat)} g`, C.text)}
    </Row>
  );
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (s: string) => void; placeholder: string }) {
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
      placeholderTextColor={C.dim}
      autoCorrect={false}
      style={{ color: C.text, fontFamily: F.body, fontSize: 16, backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 14, borderWidth: 1, borderColor: C.controlBorder, paddingHorizontal: 14, paddingVertical: 12 }}
    />
  );
}

const TABS = [
  { id: 'all', label: 'All' },
  { id: 'home', label: 'Home food' },
  { id: 'restaurant', label: 'Restaurant' },
  { id: 'packaged', label: 'Packaged' },
  { id: 'mine', label: 'My meals' },
] as const;
type Tab = (typeof TABS)[number]['id'];

export function FoodRow({ food, sub, onPress, right }: { food: Food; sub?: string; onPress: () => void; right?: string }) {
  const m = macrosFor(food, food.amount * food.units[0].grams);
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ paddingVertical: 10, borderTopWidth: 1, borderTopColor: C.border, opacity: pressed ? 0.6 : 1 })}>
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}>
          <T>{food.name}</T>
          <T k="muted" style={{ fontSize: 13 }}>{sub ?? `${portionText(food, food.amount, food.units[0].id)} · ${m.kcal} kcal · ${m.protein} g protein`}</T>
        </View>
        <T color={C.accent} style={{ fontFamily: F.head, fontSize: 22 }}>{right ?? '+'}</T>
      </Row>
    </Pressable>
  );
}

/** Search with category tabs, recent foods and My meals (stories F3, F5). */
export function FoodPicker({ onPick, mode, recipes, recent, onNewRecipe }: { onPick: (food: Food, amount?: number, unit?: string) => void; mode: DietMode; recipes: Food[]; recent: { food: Food; amount: number; unit: string }[]; onNewRecipe?: () => void }) {
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<Tab>('all');
  const pool = useMemo(() => {
    const base = tab === 'mine' ? recipes : tab === 'all' ? [...recipes, ...FOOD_LIST] : FOOD_LIST.filter((f) => (tab === 'home' ? f.cat === 'home' || f.cat === 'basic' : f.cat === tab));
    return base.filter((f) => allowedFood(f, mode) || mode === 'eatingOut');
  }, [tab, recipes, mode]);
  const results = useMemo(() => searchFoods(q, pool).slice(0, 40), [q, pool]);
  const showRecent = !q && tab === 'all' && recent.length > 0;
  return (
    <View style={{ gap: S.sm }}>
      <SearchBox value={q} onChange={setQ} placeholder={`Search ${FOOD_LIST.length}+ Indian foods: dal, roti, paneer…`} />
      <Row style={{ flexWrap: 'wrap' }} gap={S.xs}>
        {TABS.map((t) => (
          <Chip key={t.id} label={t.label} selected={tab === t.id} onPress={() => setTab(t.id)} />
        ))}
      </Row>
      {showRecent ? (
        <View>
          <T k="label">Recent</T>
          {recent.slice(0, 6).map((r) => (
            <FoodRow key={`r-${r.food.id}`} food={r.food} sub={`${portionText(r.food, r.amount, r.unit)} · ${macrosFor(r.food, gramsOf(r.food, r.amount, r.unit)).kcal} kcal`} onPress={() => onPick(r.food, r.amount, r.unit)} />
          ))}
          <View style={{ height: S.sm }} />
          <T k="label">All foods</T>
        </View>
      ) : null}
      {tab === 'mine' && recipes.length === 0 ? <T k="muted">No saved meals yet. Save a recipe once, then log it in one tap.</T> : null}
      {tab === 'mine' && onNewRecipe ? <Chip label="+ Create a recipe" onPress={onNewRecipe} /> : null}
      <View>
        {results.map((f) => (
          <FoodRow key={f.id} food={f} onPress={() => onPick(f)} />
        ))}
        {results.length === 0 && q ? <T k="muted">No match for “{q}”. Try another word, or log a quick estimate.</T> : null}
      </View>
    </View>
  );
}

export function stepFor(unitId: string): number {
  return unitId === 'g' || unitId === 'ml' ? 10 : 0.5;
}

/** Amount + unit with gram equivalents and live macros (story F3). */
export function AmountEditor({ food, amount, unit, onChange }: { food: Food; amount: number; unit: string; onChange: (amount: number, unit: string) => void }) {
  const u = unitOf(food, unit);
  const m = macrosFor(food, gramsOf(food, amount, unit));
  return (
    <View style={{ gap: S.sm }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <T k="label">Amount</T>
        {u.id !== 'g' && u.id !== 'ml' ? <T k="muted">= {Math.round(amount * u.grams)} g</T> : null}
      </Row>
      <Stepper value={amount} step={stepFor(u.id)} min={stepFor(u.id)} onChange={(v) => onChange(v, u.id)} big />
      <T k="label">Unit</T>
      <Row style={{ flexWrap: 'wrap' }} gap={S.xs}>
        {food.units.map((x) => (
          <Chip
            key={x.id}
            label={x.id === 'g' || x.id === 'ml' ? x.label : `${x.label} · ${Math.round(x.grams)} g`}
            selected={x.id === u.id}
            onPress={() => {
              if (x.id === u.id) return;
              // Keep the same grams when switching units.
              const g = amount * u.grams;
              const step = stepFor(x.id);
              onChange(Math.max(step, Math.round(g / x.grams / step) * step), x.id);
            }}
          />
        ))}
      </Row>
      <MacroLine m={m} big />
    </View>
  );
}
