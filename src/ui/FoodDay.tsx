import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { estimateIntake, portionText, DIET_MODE_LABEL, FOOD_DB, SLOT_INFO, unitOf, type Food, type MealSlot, type MealStatus, type PlannedMeal } from '@/engine';
import { setMealStatus, saveDayNutrition, today, type DayNutrition } from '@/data/repo';
import { addToMeal, deleteEntry, logMeal, makeEntry, planEntries, sumEntries, type FoodEntry } from '@/data/food';
import { useFoodDay } from '@/state/foodDay';
import { Btn, Card, Chip, ErrorState, Loading, Pill, Row, Screen, T } from './kit';
import { Meter } from './food';
import { shortDate } from './format';
import { C, F, S } from './theme';

const nowMinutes = () => {
  const d = new Date();
  return d.getHours() * 60 + d.getMinutes();
};

export function slotMinutes(time: string): number {
  const m = time.match(/(\d+):(\d+)\s*(AM|PM)/);
  if (!m) return 0;
  const h = (Number(m[1]) % 12) + (m[3] === 'PM' ? 12 : 0);
  return h * 60 + Number(m[2]);
}

export const STATUS_UI: Record<MealStatus, { label: string; color: string }> = {
  planned: { label: 'Logged', color: C.accent },
  partial: { label: 'Changed', color: C.yellow },
  skipped: { label: 'Skipped', color: C.red },
};

const GLASS_ML = 250;
const WATER_TARGET_L = 3.5;
const SUPPS = [
  { id: 'creatine', label: 'Creatine 5 g' },
  { id: 'd3', label: 'Vitamin D3' },
  { id: 'whey', label: 'Whey' },
];

export function itemsText(es: FoodEntry[]): string {
  return es
    .map((e) => {
      const f = FOOD_DB[e.foodId];
      return f ? `${f.name} ${portionText(f, e.amount, e.unit)}` : e.name;
    })
    .join(', ');
}

/** Evening protein top-up (story F2): what to add to close the gap. */
function proteinTopUp(gap: number, mode: string): { food: Food; amount: number; unit: string; protein: number } | null {
  if (gap < 12) return null;
  if (gap >= 22 && mode !== 'wholeFood') {
    const w = FOOD_DB.whey;
    const n = gap >= 40 ? 1.5 : 1;
    return { food: w, amount: n, unit: 'scoop', protein: Math.round(w.per100.p * unitOf(w, 'scoop').grams * n / 100) };
  }
  const y = FOOD_DB.greek_yogurt;
  const g = Math.min(300, Math.max(100, Math.round(((gap / y.per100.p) * 100) / 50) * 50));
  return { food: y, amount: g, unit: 'g', protein: Math.round((y.per100.p * g) / 100) };
}

export function FoodDay({ date }: { date: string }) {
  const { db, engine, data, reload, built } = useFoodDay(date);
  const [clock] = useState(nowMinutes);
  const [busy, setBusy] = useState(false);
  const isToday = date === today();

  if (engine.error) return <ErrorState message={engine.error} onRetry={engine.refresh} />;
  if (!data || !built || !engine.output || !engine.input) return <Loading />;
  const { plan, mode, dayKind } = built;
  const { dn, logs, entries } = data;
  const intake = estimateIntake(logs, plan);
  const fibre = Math.round(sumEntries(entries).fibre);
  const minimum = engine.input.profile.loggingMode === 'minimum';

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      await reload();
      await engine.refresh();
    } finally {
      setBusy(false);
    }
  };
  const update = (patch: DayNutrition) => act(() => saveDayNutrition(db, date, patch));
  const quickLog = (m: PlannedMeal) => act(() => logMeal(db, date, m.slot, planEntries(date, m), 'planned', m.item.id));

  const logFor = (slot: string) => logs.find((l) => l.slot === slot);
  const unlogged = plan.meals.filter((m) => !logFor(m.slot));
  const due = isToday ? unlogged.filter((m) => slotMinutes(SLOT_INFO[m.slot].time) <= clock + 45) : [];
  const currentSlot = isToday ? ((due[due.length - 1] ?? unlogged[0])?.slot ?? null) : null;
  const ateAllSoFar = () =>
    act(async () => {
      for (const m of due) await logMeal(db, date, m.slot, planEntries(date, m), 'planned', m.item.id);
    });

  const projected = intake.protein + unlogged.reduce((a, m) => a + m.protein, 0);
  const topUp = isToday && clock >= 17 * 60 ? proteinTopUp(plan.proteinTarget - projected, mode) : null;
  const extras = entries.filter((e) => e.slot === 'extra');
  const legacyExtras = logs.filter((l) => l.slot === 'extra' && !l.exact);
  const nothingLogged = logs.length === 0 && entries.length === 0;
  const glasses = Math.round(((dn.waterL ?? 0) * 1000) / GLASS_ML);
  const supps = new Set([...(dn.supps ?? []), ...(dn.creatine ? ['creatine'] : [])]);

  const footer = (
    <Row>
      <Btn style={{ flex: 1 }} title="+ Add food" onPress={() => router.push({ pathname: '/food/add', params: { date } })} />
      <Btn style={{ flex: 1 }} kind="secondary" title="Eating out" onPress={() => router.push({ pathname: '/food/out', params: { date } })} />
    </Row>
  );

  return (
    <Screen footer={footer} edges={isToday ? ['top'] : ['bottom']}>
      <Row style={{ justifyContent: 'space-between' }}>
        <View>
          <T k="label">{shortDate(date)}</T>
          <T k="h1">{isToday ? 'Food today' : 'Food'}</T>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 6 }}>
          <Pill text={dayKind === 'gym' ? 'Gym day' : dayKind === 'run' ? 'Run day' : 'Rest day'} color={dayKind === 'run' ? C.blue : C.muted} />
          <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: '/food/mode', params: { date } })}>
            <Pill text={`${DIET_MODE_LABEL[mode]}${dn.dinnerOut ? ' · dinner out' : ''} ▾`} color={C.violet} />
          </Pressable>
        </View>
      </Row>

      <Card>
        <Meter label="Protein" value={intake.protein} target={plan.proteinTarget} unit="g" color={C.accent} />
        <Meter label="Calories" value={intake.kcal} target={plan.targetKcal} unit="kcal" color={C.violet} overColor={C.orange} />
        <Meter label="Fibre" value={fibre} target={30} unit="g" color={C.blue} />
        <Row style={{ justifyContent: 'space-between' }}>
          <T k="muted" style={{ flex: 1 }}>
            {intake.loggedSlots} of 6 meals logged{intake.loggedSlots >= 3 ? ' · includes 80 kcal for cooking oil' : ''}
          </T>
          <Btn small kind="ghost" title="Why these?" onPress={() => router.push({ pathname: '/food/plan', params: { date } })} />
        </Row>
        {plan.adjustment ? <T k="small" color={C.yellow}>{plan.adjustment.text}</T> : null}
      </Card>

      {!isToday && nothingLogged ? (
        <Card accent={C.yellow}>
          <T k="h3">Nothing logged this day</T>
          <T k="muted">A quick guess keeps your calorie review honest. Guesses count half.</T>
          <Btn kind="secondary" title="Fill a missed day" onPress={() => router.push({ pathname: '/food/missed', params: { date } })} />
        </Card>
      ) : null}

      {topUp ? (
        <Card accent={C.accent}>
          <T k="h3">Protein gap: {plan.proteinTarget - projected} g</T>
          <T>
            Have {portionText(topUp.food, topUp.amount, topUp.unit)} {topUp.food.name.toLowerCase()} with dinner (+{topUp.protein} g).
          </T>
          <Btn small kind="secondary" title="I had it" disabled={busy} onPress={() => act(() => addToMeal(db, date, 'extra', [makeEntry(date, 'extra', topUp.food, topUp.amount, topUp.unit)], null))} />
        </Card>
      ) : null}

      {minimum ? (
        <Card accent={C.blue}>
          <T k="h3">Ate to plan today?</T>
          <Row>
            {(['yes', 'mostly', 'no'] as const).map((a) => (
              <Chip key={a} label={{ yes: 'Yes', mostly: 'Mostly', no: 'No' }[a]} selected={dn.answer === a} onPress={() => update({ answer: a })} />
            ))}
          </Row>
          <T k="muted">Minimum logging mode. Logging each meal below is optional.</T>
        </Card>
      ) : null}

      {due.length > 1 ? <Btn kind="secondary" title={`Ate all ${due.length} meals so far as planned`} disabled={busy} onPress={ateAllSoFar} /> : null}

      <Card style={{ gap: 0, paddingVertical: S.sm }}>
        {plan.meals.map((m, i) => {
          const log = logFor(m.slot);
          const st = log ? STATUS_UI[log.status] : null;
          const es = entries.filter((e) => e.slot === m.slot);
          const items = log?.status === 'skipped' ? 'Skipped' : es.length ? itemsText(es) : itemsText(planEntries(date, m));
          const kcal = es.length ? Math.round(sumEntries(es).kcal) : m.kcal;
          const isCurrent = m.slot === currentSlot;
          return (
            <Pressable
              key={m.slot}
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/food/meal', params: { date, slot: m.slot } })}
              style={({ pressed }) => ({ paddingVertical: S.md, borderTopWidth: i ? 1 : 0, borderTopColor: C.border, opacity: pressed ? 0.6 : 1 })}>
              <Row style={{ alignItems: 'flex-start' }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <T k="label" color={isCurrent ? C.accent : undefined}>
                    {isCurrent ? 'Now · ' : ''}
                    {SLOT_INFO[m.slot].time} · {SLOT_INFO[m.slot].label}
                  </T>
                  <T style={{ fontFamily: F.semi }} numberOfLines={1}>{m.item.name}</T>
                  <T k="muted" style={{ fontSize: 13 }} numberOfLines={2}>{items}</T>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 6 }}>
                  <T k="small" style={{ fontFamily: F.head }} color={C.violet}>{log?.status === 'skipped' ? '0' : kcal} kcal</T>
                  {st ? <Pill text={st.label} color={st.color} /> : <Btn small kind={isCurrent ? 'primary' : 'ghost'} title="+ Log" disabled={busy} onPress={() => quickLog(m)} />}
                </View>
              </Row>
            </Pressable>
          );
        })}
      </Card>

      {plan.addon ? (
        <Card accent={logFor('addon') ? C.accent : undefined}>
          <T k="label">Run-day carbs</T>
          <T style={{ fontFamily: F.semi }}>{plan.addon.name}</T>
          <Row gap={S.xs}>
            {(['planned', 'skipped'] as const).map((s) => (
              <Chip
                key={s}
                label={s === 'planned' ? 'Had it' : 'Skipped'}
                color={STATUS_UI[s].color}
                selected={logFor('addon')?.status === s}
                onPress={() => act(() => setMealStatus(db, date, 'addon', plan.addon!.id, logFor('addon')?.status === s ? null : s, plan.addon!.kcal))}
              />
            ))}
          </Row>
        </Card>
      ) : null}

      {extras.length || legacyExtras.length ? (
        <Card>
          <T k="label">Extra food</T>
          {extras.map((e) => (
            <Row key={e.id} style={{ justifyContent: 'space-between' }}>
              <T k="small" style={{ flex: 1 }}>{itemsText([e])}</T>
              <T k="muted">{Math.round(e.kcal)} kcal</T>
              <Btn small kind="ghost" title="Remove" onPress={() => act(() => deleteEntry(db, e))} />
            </Row>
          ))}
          {legacyExtras.map((e) => (
            <Row key={`l${e.id}`} style={{ justifyContent: 'space-between' }}>
              <T k="small" style={{ flex: 1 }}>Extra (older log)</T>
              <T k="muted">{e.kcal ?? 0} kcal</T>
            </Row>
          ))}
        </Card>
      ) : null}

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <T k="label">Water</T>
          <T k="small" style={{ fontFamily: F.head }} color={C.blue}>
            {((glasses * GLASS_ML) / 1000).toFixed(2).replace(/0$/, '')} / {WATER_TARGET_L} L
          </T>
        </Row>
        <Row style={{ flexWrap: 'wrap' }} gap={6}>
          {Array.from({ length: Math.max(14, glasses) }, (_, i) => (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={`${i + 1} glasses`}
              onPress={() => update({ waterL: ((i + 1 === glasses ? i : i + 1) * GLASS_ML) / 1000 })}
              style={{ width: 20, height: 28, borderRadius: 5, borderWidth: 1.5, borderColor: C.blue, backgroundColor: i < glasses ? C.blue : 'transparent' }}
            />
          ))}
        </Row>
        <Row>
          <Btn small kind="secondary" title="+ 1 glass" onPress={() => update({ waterL: ((glasses + 1) * GLASS_ML) / 1000 })} />
          <T k="muted">Tap a glass to set. 250 ml each.</T>
        </Row>
        <T k="label">Supplements</T>
        <Row style={{ flexWrap: 'wrap' }} gap={S.xs}>
          {SUPPS.map((s) => (
            <Chip
              key={s.id}
              label={`${supps.has(s.id) ? '✓ ' : ''}${s.label}`}
              selected={supps.has(s.id)}
              color={C.accent}
              onPress={() => {
                const next = new Set(supps);
                if (next.has(s.id)) next.delete(s.id);
                else next.add(s.id);
                update({ supps: [...next], creatine: next.has('creatine') });
              }}
            />
          ))}
        </Row>
      </Card>

      {isToday ? (
        <Row>
          <Btn style={{ flex: 1 }} small kind="ghost" title="Food history" onPress={() => router.push('/food/history')} />
          <Btn style={{ flex: 1 }} small kind="ghost" title="My recipes" onPress={() => router.push('/food/recipe')} />
        </Row>
      ) : null}

      {isToday && engine.output.review.explanation ? (
        <Card accent={engine.output.review.kcalChange ? C.yellow : undefined}>
          <T k="label">Calorie review</T>
          <T k="small">{engine.output.review.explanation}</T>
          {engine.output.review.adherence != null ? <Pill text={`Meals on plan ${Math.round(engine.output.review.adherence * 100)}%`} color={engine.output.review.adherence >= 0.8 ? C.accent : C.yellow} /> : null}
        </Card>
      ) : null}
    </Screen>
  );
}

export type { MealSlot };
