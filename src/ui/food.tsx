import { useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { allowedFood, macrosFor, gramsOf, portionText, searchFoods, unitOf, FOOD_LIST, type DietMode, type Food, type Macros } from '@/engine';
import { Chip, Meter as KitMeter, Sep, Stepper, T } from './kit';
import { Icon } from './icons';
import { C, F, S } from './theme';

/** Labelled meter with a "37 g to go" note. */
export function Meter({ label, value, target, unit, color, overColor, note }: { label: string; value: number; target: number; unit: string; color: string; overColor?: string; note?: string }) {
  const left = Math.round(target - value);
  const over = left < 0;
  return (
    <KitMeter
      label={label}
      value={Math.round(value)}
      target={target}
      unit={unit}
      color={over && overColor ? overColor : color}
      note={note ?? (over ? `${-left} ${unit} over` : left === 0 ? 'On target' : `${left} ${unit} to go`)}
      noteColor={over && overColor ? overColor : undefined}
    />
  );
}

export function MacroLine({ m, big }: { m: Macros; big?: boolean }) {
  const cell = (label: string, v: string, unit: string, color: string) => (
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={{ color: C.muted, fontSize: 12, fontFamily: F.medium }}>{label}</Text>
      <Text style={{ fontFamily: F.head, fontSize: big ? 22 : 17, color }}>
        {v}
        <Text style={{ fontFamily: F.body, fontSize: 12, color: C.muted }}> {unit}</Text>
      </Text>
    </View>
  );
  return (
    <View style={{ flexDirection: 'row', gap: S.sm }}>
      {cell('Calories', String(Math.round(m.kcal)), 'kcal', C.text)}
      {cell('Protein', String(Math.round(m.protein)), 'g', C.accent)}
      {cell('Carbs', String(Math.round(m.carbs)), 'g', C.text)}
      {cell('Fat', String(Math.round(m.fat)), 'g', C.text)}
    </View>
  );
}

export function SearchBox({ value, onChange, placeholder, autoFocus }: { value: string; onChange: (s: string) => void; placeholder: string; autoFocus?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, height: 48, borderRadius: 24, paddingHorizontal: 16, backgroundColor: C.pill, borderWidth: 1, borderColor: C.pillBorder }}>
      <Icon name="search" size={18} color={C.muted} />
      <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={C.muted} autoCorrect={false} autoFocus={autoFocus} style={{ flex: 1, color: C.text, fontFamily: F.body, fontSize: 15 }} />
    </View>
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

const CAT_NAME: Record<string, string> = { home: 'Home food', basic: 'Home food', restaurant: 'Restaurant', packaged: 'Packaged', recipe: 'My meal' };

/** One food in a list: name, "Home food · per katori", protein on the right. */
export function FoodRow({ food, sub, onPress, right }: { food: Food; sub?: string; onPress: () => void; right?: string }) {
  const u = food.units[0];
  const m = macrosFor(food, food.amount * u.grams);
  const per = u.id === 'g' || u.id === 'ml' ? `per 100 ${u.id}` : `per ${u.label.replace(/s$/, '').replace(/ \(.*\)/, '').toLowerCase()}`;
  const per1 = u.id === 'g' || u.id === 'ml' ? macrosFor(food, 100) : macrosFor(food, u.grams);
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: C.text, fontSize: 15, fontFamily: F.medium }}>{food.name}</Text>
        <Text style={{ color: C.muted, fontSize: 13, fontFamily: F.body }}>{sub ?? `${CAT_NAME[food.cat] ?? 'Food'} · ${per} · ${Math.round(per1.kcal)} kcal`}</Text>
      </View>
      <Text style={{ color: C.accent, fontFamily: F.head, fontSize: 15 }}>{right ?? `${Math.round(sub ? m.protein : per1.protein)} g`}</Text>
    </Pressable>
  );
}

/** Search with category tabs, recent foods and My meals. */
export function FoodPicker({ onPick, mode, recipes, recent, onNewRecipe, autoFocus }: { onPick: (food: Food, amount?: number, unit?: string) => void; mode: DietMode; recipes: Food[]; recent: { food: Food; amount: number; unit: string }[]; onNewRecipe?: () => void; autoFocus?: boolean }) {
  const [q, setQ] = useState('');
  const [tab, setTab] = useState<Tab>('all');
  const pool = useMemo(() => {
    const base = tab === 'mine' ? recipes : tab === 'all' ? [...recipes, ...FOOD_LIST] : FOOD_LIST.filter((f) => (tab === 'home' ? f.cat === 'home' || f.cat === 'basic' : f.cat === tab));
    return base.filter((f) => allowedFood(f, mode) || mode === 'eatingOut');
  }, [tab, recipes, mode]);
  const results = useMemo(() => searchFoods(q, pool).slice(0, 40), [q, pool]);
  const showRecent = !q && tab === 'all' && recent.length > 0;
  return (
    <View style={{ gap: S.md }}>
      <SearchBox value={q} onChange={setQ} placeholder={`Search ${FOOD_LIST.length}+ foods`} autoFocus={autoFocus} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {TABS.map((t) => (
          <Chip key={t.id} label={t.label} selected={tab === t.id} onPress={() => setTab(t.id)} />
        ))}
      </View>
      {showRecent ? (
        <View>
          <T k="label">Recent</T>
          {recent.slice(0, 5).map((r, i) => (
            <View key={`r-${r.food.id}`}>
              {i ? <Sep /> : null}
              <FoodRow food={r.food} sub={`${portionText(r.food, r.amount, r.unit)} · ${macrosFor(r.food, gramsOf(r.food, r.amount, r.unit)).kcal} kcal`} onPress={() => onPick(r.food, r.amount, r.unit)} />
            </View>
          ))}
          <View style={{ height: S.sm }} />
          <T k="label">All foods</T>
        </View>
      ) : null}
      {tab === 'mine' && recipes.length === 0 ? <T k="muted">No saved meals yet. Save a recipe once, then log it in one tap.</T> : null}
      {tab === 'mine' && onNewRecipe ? <Chip label="+ New recipe" onPress={onNewRecipe} /> : null}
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

/** Unit picker list: "Pieces · 1 piece ≈ 30 g". */
export function UnitList({ food, unit, onPick }: { food: Food; unit: string; onPick: (unitId: string) => void }) {
  return (
    <View>
      {food.units.map((x, i) => {
        const on = x.id === unit;
        return (
          <View key={x.id}>
            {i ? <Sep /> : null}
            <Pressable accessibilityRole="button" onPress={() => onPick(x.id)} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 54, gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.text, fontSize: 15, fontFamily: F.medium }}>{x.label}</Text>
                <Text style={{ color: C.muted, fontSize: 13, fontFamily: F.body }}>{x.id === 'g' || x.id === 'ml' ? 'Weigh it' : `1 ${x.label.replace(/s$/, '').replace(/ \(.*\)/, '').toLowerCase()} ≈ ${Math.round(x.grams)} g`}</Text>
              </View>
              {on ? <Icon name="check" size={18} color={C.accent} /> : null}
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

/** Amount + unit with gram equivalents and live macros. */
export function AmountEditor({ food, amount, unit, onChange }: { food: Food; amount: number; unit: string; onChange: (amount: number, unit: string) => void }) {
  const u = unitOf(food, unit);
  const m = macrosFor(food, gramsOf(food, amount, unit));
  const switchUnit = (id: string) => {
    if (id === u.id) return;
    const x = unitOf(food, id);
    const g = amount * u.grams;
    const step = stepFor(x.id);
    onChange(Math.max(step, Math.round(g / x.grams / step) * step), x.id);
  };
  return (
    <View style={{ gap: S.md }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T k="label">Amount</T>
        {u.id !== 'g' && u.id !== 'ml' ? <T k="muted">= {Math.round(amount * u.grams)} g</T> : null}
      </View>
      <Stepper value={amount} step={stepFor(u.id)} min={stepFor(u.id)} onChange={(v) => onChange(v, u.id)} big />
      <T k="label">Unit</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {food.units.map((x) => (
          <Chip key={x.id} label={x.label} selected={x.id === u.id} onPress={() => switchUnit(x.id)} />
        ))}
      </View>
      <MacroLine m={m} big />
    </View>
  );
}
