import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { estimateIntake, portionText, DIET_MODE_LABEL, FOOD_DB, SLOT_INFO, type MealSlot, type MealStatus, type PlannedMeal } from '@/engine';
import { setMealStatus, saveDayNutrition, today, type DayNutrition } from '@/data/repo';
import { addToMeal, deleteEntry, logMeal, makeEntry, planEntries, sumEntries, type FoodEntry } from '@/data/food';
import { useFoodDay } from '@/state/foodDay';
import { proteinTopUp } from '@/state/foodTips';
import { Btn, Card, Chip, ErrorState, Hero, Loading, PageHeader, Screen, Sep, T, Tag, TopBar } from './kit';
import { Meter } from './food';
import { longDate, weekdayLong } from './format';
import { C, F } from './theme';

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

export function itemsText(es: FoodEntry[]): string {
  return es
    .map((e) => {
      const f = FOOD_DB[e.foodId];
      return f ? `${f.name} ${portionText(f, e.amount, e.unit)}` : e.name;
    })
    .join(', ');
}

const shortTime = (t: string) => t.replace(/\s*(AM|PM)/, '');

/** Food today / past day: mode, targets, the 6-meal day clock, tips. */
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
  const projected = intake.protein + unlogged.reduce((a, m) => a + m.protein, 0);
  const gap = Math.round(plan.proteinTarget - intake.protein);
  const evening = isToday && clock >= 17 * 60;
  const top = evening ? proteinTopUp(Math.round(plan.proteinTarget - projected), mode) : null;
  const extras = entries.filter((e) => e.slot === 'extra');
  const nothingLogged = logs.length === 0 && entries.length === 0;
  const nextSlot = isToday ? (unlogged.find((m) => slotMinutes(SLOT_INFO[m.slot].time) + 60 >= clock)?.slot ?? null) : null;
  const dayName = dayKind === 'gym' ? 'gym day' : dayKind === 'run' ? 'run day' : 'rest day';
  const overKcal = Math.round(intake.kcal - plan.targetKcal);

  const header = isToday ? (
    <TopBar over={`${weekdayLong(date)} · ${dayName}`} title="Food" pill={`${DIET_MODE_LABEL[mode]}${dn.dinnerOut ? ' · out' : ''}`} pillColor={C.violet} onPill={() => router.push({ pathname: '/food/mode', params: { date } })} />
  ) : null;

  return (
    <Screen tabs={isToday} header={isToday ? undefined : <PageHeader action="Edit" onAction={() => router.push({ pathname: '/food/add', params: { date } })} />}>
      {header ?? (
        <View style={{ gap: 4, paddingHorizontal: 4 }}>
          <Text style={{ color: C.tealLight, fontSize: 12, fontFamily: F.semi, letterSpacing: 0.7, textTransform: 'uppercase' }}>{dayKind === 'run' ? 'Run day' : dayKind === 'gym' ? 'Gym day' : 'Rest day'}</Text>
          <Text style={{ color: C.text, fontFamily: F.head, fontSize: 30, letterSpacing: -1 }}>{longDate(date)}</Text>
        </View>
      )}

      <Card title="Today's targets" link="Why these?" onLink={() => router.push({ pathname: '/food/plan', params: { date } })}>
        <Meter label="Protein" value={intake.protein} target={plan.proteinTarget} unit="g" color={C.accent} />
        <Meter label="Calories" value={intake.kcal} target={plan.targetKcal} unit="kcal" color={C.violet} overColor={C.orange} note={overKcal > 0 ? `${overKcal} kcal over` : undefined} />
        <Meter label="Fibre" value={fibre} target={30} unit="g" color={C.blue} />
        {plan.adjustment ? (
          <T k="small" color={C.yellow}>
            {plan.adjustment.text}
          </T>
        ) : null}
      </Card>

      {!isToday && nothingLogged ? (
        <Hero tone="warn" eyebrow="Not logged" title="Fill in this day?" sub="One tap is enough. Guesses count half in your 2-week review.">
          <Btn title="Fill a missed day" style={{ alignSelf: 'flex-start' }} onPress={() => router.push({ pathname: '/food/missed', params: { date } })} />
        </Hero>
      ) : null}

      {minimum ? (
        <Card title="Ate to plan today?">
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(['yes', 'mostly', 'no'] as const).map((a) => (
              <Chip key={a} label={{ yes: 'Yes', mostly: 'Mostly', no: 'No' }[a]} selected={dn.answer === a} onPress={() => update({ answer: a })} />
            ))}
          </View>
          <T k="muted">Minimum logging mode. Logging each meal is optional.</T>
        </Card>
      ) : null}

      <Card title="Meals" link="Meal plan" onLink={() => router.push({ pathname: '/food/plan', params: { date, tab: 'meals' } })} pad={false}>
        <View>
          {plan.meals.map((m, i) => {
            const log = logFor(m.slot);
            const st = log ? STATUS_UI[log.status] : null;
            const es = entries.filter((e) => e.slot === m.slot);
            const items = es.length ? itemsText(es) : m.item.name;
            const kcal = log?.status === 'skipped' ? null : es.length ? Math.round(sumEntries(es).kcal) : Math.round(m.kcal);
            const now = m.slot === nextSlot;
            return (
              <View key={m.slot}>
                {i ? <Sep /> : null}
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: '/food/meal', params: { date, slot: m.slot } })}
                  style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 12, minHeight: 64, opacity: pressed ? 0.7 : 1 }, now && { backgroundColor: 'rgba(94,234,212,0.06)' }]}>
                  <Text style={{ width: 40, color: now ? C.tealLight : C.muted, fontSize: 12, fontFamily: F.medium }}>{shortTime(SLOT_INFO[m.slot].time)}</Text>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ color: C.text, fontSize: 15, fontFamily: F.semi }}>{SLOT_INFO[m.slot].label}</Text>
                    <Text numberOfLines={2} style={{ color: C.muted, fontSize: 13, fontFamily: F.body }}>
                      {log?.status === 'skipped' ? 'Skipped' : items}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 6 }}>
                    {kcal != null && (st || !isToday) ? <Text style={{ color: C.text, fontFamily: F.head, fontSize: 15 }}>{kcal.toLocaleString('en-IN')}</Text> : null}
                    {st ? (
                      <Tag text={st.label} color={st.color} />
                    ) : (
                      <Pressable accessibilityRole="button" disabled={busy} onPress={() => quickLog(m)} style={{ height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: now ? C.primary : C.pill, borderWidth: now ? 0 : 1, borderColor: C.pillBorder, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={{ color: now ? C.primaryText : C.text, fontFamily: F.semi, fontSize: 13 }}>+ Log</Text>
                      </Pressable>
                    )}
                  </View>
                </Pressable>
              </View>
            );
          })}
          {plan.addon ? (
            <>
              <Sep />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 12 }}>
                <Text style={{ width: 40, color: C.muted, fontSize: 12, fontFamily: F.medium }}>Run</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: C.text, fontSize: 15, fontFamily: F.semi }}>Run-day carbs</Text>
                  <Text style={{ color: C.muted, fontSize: 13, fontFamily: F.body }}>
                    {plan.addon.name} · +{plan.addon.kcal} kcal
                  </Text>
                </View>
                {logFor('addon') ? (
                  <Pressable onPress={() => act(() => setMealStatus(db, date, 'addon', plan.addon!.id, null))}>
                    <Tag text={STATUS_UI[logFor('addon')!.status].label} color={STATUS_UI[logFor('addon')!.status].color} />
                  </Pressable>
                ) : (
                  <Btn small kind="secondary" title="+ Log" onPress={() => act(() => setMealStatus(db, date, 'addon', plan.addon!.id, 'planned', plan.addon!.kcal))} />
                )}
              </View>
            </>
          ) : null}
          {extras.map((e) => (
            <View key={e.id}>
              <Sep />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 12 }}>
                <Text style={{ width: 40, color: C.muted, fontSize: 12, fontFamily: F.medium }}>Extra</Text>
                <Text style={{ flex: 1, color: C.text, fontSize: 14, fontFamily: F.body }}>{itemsText([e])}</Text>
                <Text style={{ color: C.text, fontFamily: F.head, fontSize: 15 }}>{Math.round(e.kcal)}</Text>
                <Pressable accessibilityLabel="Remove" hitSlop={10} onPress={() => act(() => deleteEntry(db, e))}>
                  <Text style={{ color: C.red, fontSize: 13, fontFamily: F.medium }}>Remove</Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      </Card>

      {top && gap > 0 ? (
        <Card accent={C.accent} title={`${gap} g protein to go`}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <T k="small" style={{ flex: 1 }}>
              Add {top.label} to dinner (+{top.protein} g)
            </T>
            <Btn small title="Add" disabled={busy} onPress={() => act(() => addToMeal(db, date, 'dinner' as MealSlot, [makeEntry(date, 'dinner', top.food, top.amount, top.unit)], null))} />
          </View>
        </Card>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Btn grow title="+ Add food" onPress={() => router.push({ pathname: '/food/add', params: { date } })} />
        <Btn kind="secondary" title="Water" icon="drop" onPress={() => router.push({ pathname: '/food/water', params: { date } })} />
        <Btn kind="secondary" title="Eating out" onPress={() => router.push({ pathname: '/food/out', params: { date } })} />
      </View>

      {isToday ? (
        <Card pad={false}>
          <FoodLink title="Food history" sub="Days, weeks, top foods" onPress={() => router.push('/food/history')} />
          <Sep />
          <FoodLink title="This week’s menu" sub="Grocery list and Sunday meal prep" onPress={() => router.push('/food/menu')} />
          <Sep />
          <FoodLink title="My recipes" sub="Save a home dish once, log it in one tap" onPress={() => router.push('/food/recipe')} />
          {engine.output.review.ready ? (
            <>
              <Sep />
              <FoodLink title="2-week calorie review" sub={engine.output.review.kcalChange ? `Suggests ${engine.output.review.kcalChange > 0 ? '+' : ''}${engine.output.review.kcalChange} kcal` : 'On pace'} onPress={() => router.push('/food/review')} />
            </>
          ) : null}
        </Card>
      ) : null}
    </Screen>
  );
}

function FoodLink({ title, sub, onPress }: { title: string; sub: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ paddingHorizontal: 20, paddingVertical: 14, opacity: pressed ? 0.7 : 1, flexDirection: 'row', alignItems: 'center' })}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: C.text, fontSize: 15, fontFamily: F.medium }}>{title}</Text>
        <Text style={{ color: C.muted, fontSize: 13, fontFamily: F.body }}>{sub}</Text>
      </View>
      <Text style={{ color: C.muted, fontSize: 18 }}>›</Text>
    </Pressable>
  );
}

export type { MealSlot };
