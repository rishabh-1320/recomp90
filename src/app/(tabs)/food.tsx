import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import {
  buildDayMeals,
  estimateIntake,
  DIET_MODE_LABEL,
  EXTRAS,
  FOODS,
  PANEER_GUARDRAIL,
  RESTAURANT_PICKS,
  SLOT_INFO,
  type DietMode,
  type MealLog,
  type MealStatus,
  type PlannedMeal,
} from '@/engine';
import { useEngine } from '@/state/engine';
import { addExtra, deleteMealLog, getDayNutrition, getMealLogs, saveDayNutrition, setMealStatus, today, type DayNutrition } from '@/data/repo';
import { Btn, Card, Chip, Divider, NumInput, Pill, Row, Screen, Stepper, T } from '@/ui/kit';
import { C, S } from '@/ui/theme';

const STATUS: { s: MealStatus; label: string; color: string }[] = [
  { s: 'planned', label: 'Ate it', color: C.accent },
  { s: 'partial', label: 'Half', color: C.yellow },
  { s: 'skipped', label: 'Skipped', color: C.red },
];

function Bar({ value, target, color }: { value: number; target: number; color: string }) {
  const pct = Math.min(1, target > 0 ? value / target : 0);
  return (
    <View style={{ height: 8, backgroundColor: C.cardAlt, borderRadius: 4 }}>
      <View style={{ width: `${pct * 100}%`, height: 8, borderRadius: 4, backgroundColor: color }} />
    </View>
  );
}

export default function FoodScreen() {
  const db = useSQLiteContext();
  const { output, input, refresh } = useEngine();
  const [dn, setDn] = useState<DayNutrition>({});
  const [logs, setLogs] = useState<(MealLog & { id: number })[]>([]);
  const [swapSlot, setSwapSlot] = useState<string | null>(null);
  const [showExtras, setShowExtras] = useState(false);
  const [customKcal, setCustomKcal] = useState<number | null>(null);
  const date = today();

  const load = useCallback(async () => {
    setDn(await getDayNutrition(db, date));
    setLogs(await getMealLogs(db, date));
  }, [db, date]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!output || !input) return <Screen><T>Loading…</T></Screen>;
  const day = output.week.find((d) => d.date === date)!;
  const mode: DietMode = dn.mode ?? input.profile.dietMode ?? 'eggetarian';
  const runDay = day.slot.kind === 'run' && day.status !== 'skipped';
  const plan = buildDayMeals({
    date,
    mode,
    targetKcal: day.kcalTarget,
    proteinTarget: day.proteinTarget,
    runDay,
    dinnerOut: !!dn.dinnerOut,
    week1Ramp: !!input.profile.week1ProteinRamp,
    programWeek: output.programWeek,
    choices: dn.choices,
  });
  const intake = estimateIntake(logs, plan);
  const minimum = input.profile.loggingMode === 'minimum';

  const update = async (patch: DayNutrition) => {
    setDn(await saveDayNutrition(db, date, patch));
    await refresh();
  };
  const mark = async (m: PlannedMeal | { slot: 'addon'; item: { id: string }; kcal: number }, s: MealStatus) => {
    const current = logs.find((l) => l.slot === m.slot);
    const clear = current?.status === s && current.itemId === m.item.id;
    await setMealStatus(db, date, m.slot, m.item.id, clear ? null : s, m.kcal);
    await load();
    await refresh();
  };
  const choose = async (m: PlannedMeal, itemId: string) => {
    await update({ choices: { ...(dn.choices ?? {}), [m.slot]: itemId } });
    const current = logs.find((l) => l.slot === m.slot);
    if (current) await setMealStatus(db, date, m.slot, itemId, current.status, FOODS[itemId].kcal);
    setSwapSlot(null);
    await load();
  };

  const extras = logs.filter((l) => l.slot === 'extra');

  return (
    <Screen>
      <T k="h1">Food</T>
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <T k="h3">
            {intake.kcal} / {plan.targetKcal} kcal
          </T>
          <T k="h3">
            {intake.protein} / {plan.proteinTarget} g P
          </T>
        </Row>
        <Bar value={intake.kcal} target={plan.targetKcal} color={intake.kcal > plan.targetKcal + 150 ? C.orange : C.accent} />
        <Bar value={intake.protein} target={plan.proteinTarget} color={C.blue} />
        <T k="muted">
          Plan: {plan.plannedKcal} kcal, {plan.plannedProtein} g protein{runDay ? ' (run day)' : ''}. Logged {intake.loggedSlots} of 6 meals.
        </T>
        {plan.adjustment ? <T k="small" color={C.yellow}>{plan.adjustment.text}</T> : null}
        {plan.notes.map((n) => (
          <T key={n} k="muted">• {n}</T>
        ))}
      </Card>

      <Card>
        <T k="label">Diet mode today</T>
        <Row style={{ flexWrap: 'wrap' }}>
          {(Object.keys(DIET_MODE_LABEL) as DietMode[]).map((m) => (
            <Chip key={m} label={DIET_MODE_LABEL[m]} selected={mode === m} onPress={() => update({ mode: m, choices: {} })} />
          ))}
        </Row>
        {mode !== 'eatingOut' ? <Chip label="Dinner out tonight" selected={!!dn.dinnerOut} onPress={() => update({ dinnerOut: !dn.dinnerOut })} /> : null}
      </Card>

      {(dn.dinnerOut || mode === 'eatingOut') && (
        <Card accent={C.orange}>
          <T k="label">Smart restaurant picks</T>
          {RESTAURANT_PICKS.map((r) => (
            <T key={r} k="small">• {r}</T>
          ))}
        </Card>
      )}

      {minimum ? (
        <Card accent={C.blue}>
          <T k="h3">Ate to plan today?</T>
          <Row>
            {(['yes', 'mostly', 'no'] as const).map((a) => (
              <Chip key={a} label={a} selected={dn.answer === a} onPress={() => update({ answer: a })} />
            ))}
          </Row>
          <T k="muted">Minimum logging mode. Per-meal logging below is optional.</T>
        </Card>
      ) : null}

      {plan.meals.map((m) => {
        const log = logs.find((l) => l.slot === m.slot);
        return (
          <Card key={m.slot} accent={log ? STATUS.find((x) => x.s === log.status)?.color : C.border}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T k="label">
                {SLOT_INFO[m.slot].time} · {SLOT_INFO[m.slot].label}
              </T>
              <T k="muted">
                {m.kcal} kcal · {m.protein} g
              </T>
            </Row>
            <T k="small" style={{ fontWeight: '700' }}>{m.item.name}</T>
            {m.note ? <T k="muted" color={C.orange}>{m.note}</T> : null}
            {m.item.paneer ? <T k="muted" color={C.yellow}>{PANEER_GUARDRAIL}</T> : null}
            <Row style={{ flexWrap: 'wrap' }} gap={S.xs}>
              {STATUS.map((x) => (
                <Chip key={x.s} label={x.label} color={x.color} selected={log?.status === x.s} onPress={() => mark(m, x.s)} />
              ))}
              {m.options.length > 1 ? <Chip label="Swap" selected={swapSlot === m.slot} onPress={() => setSwapSlot(swapSlot === m.slot ? null : m.slot)} /> : null}
            </Row>
            {swapSlot === m.slot ? (
              <View style={{ gap: S.xs }}>
                {m.options
                  .filter((o) => o.id !== m.item.id)
                  .map((o) => (
                    <Btn key={o.id} small kind="ghost" title={`${o.name} · ${o.kcal} kcal · ${o.protein} g`} onPress={() => choose(m, o.id)} />
                  ))}
              </View>
            ) : null}
          </Card>
        );
      })}

      {plan.addon ? (
        <Card accent={logs.find((l) => l.slot === 'addon') ? C.accent : C.border}>
          <T k="label">Run-day carbs</T>
          <T k="small" style={{ fontWeight: '700' }}>{plan.addon.name}</T>
          <Row gap={S.xs}>
            {STATUS.map((x) => (
              <Chip
                key={x.s}
                label={x.label}
                color={x.color}
                selected={logs.find((l) => l.slot === 'addon')?.status === x.s}
                onPress={() => mark({ slot: 'addon', item: plan.addon!, kcal: plan.addon!.kcal }, x.s)}
              />
            ))}
          </Row>
        </Card>
      ) : null}

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <T k="label">Extra or off-plan food</T>
          <Btn small kind="ghost" title={showExtras ? 'Close' : '+ Add'} onPress={() => setShowExtras(!showExtras)} />
        </Row>
        {extras.map((e) => (
          <Row key={e.id} style={{ justifyContent: 'space-between' }}>
            <T k="small">{e.itemId ? FOODS[e.itemId]?.name : 'Custom'}</T>
            <Row>
              <T k="muted">{e.kcal ?? (e.itemId ? FOODS[e.itemId]?.kcal : 0)} kcal</T>
              <Btn small kind="ghost" title="✕" onPress={() => deleteMealLog(db, e.id).then(load).then(refresh)} />
            </Row>
          </Row>
        ))}
        {showExtras ? (
          <>
            <Row style={{ flexWrap: 'wrap' }} gap={S.xs}>
              {EXTRAS.map((x) => (
                <Chip key={x.id} label={`${x.name} (${x.kcal})`} onPress={() => addExtra(db, date, x.id).then(load).then(refresh)} />
              ))}
            </Row>
            <Divider />
            <Row>
              <NumInput value={customKcal} onChange={setCustomKcal} unit="kcal" width={90} />
              <Btn small title="Add custom" disabled={!customKcal} onPress={() => addExtra(db, date, null, customKcal ?? 0, 0).then(() => setCustomKcal(null)).then(load).then(refresh)} />
            </Row>
          </>
        ) : null}
      </Card>

      <Card>
        <T k="label">Daily habits</T>
        <Row style={{ flexWrap: 'wrap' }}>
          <Chip label="Creatine 5 g" selected={!!dn.creatine} onPress={() => update({ creatine: !dn.creatine })} />
          <Chip label="Fibre: 2 bowls salad/sabzi" selected={!!dn.fibreOk} onPress={() => update({ fibreOk: !dn.fibreOk })} />
        </Row>
        <T k="small">Water (target 3.5–4 L)</T>
        <Stepper value={dn.waterL ?? 0} step={0.25} onChange={(v) => update({ waterL: v })} unit="litres" />
        <T k="muted">Start with 500 ml water and a pinch of salt on waking. Isabgol at night helps with high-protein foods.</T>
      </Card>

      {output.review.explanation ? (
        <Card accent={output.review.kcalChange ? C.yellow : C.dim}>
          <T k="label">4-week body composition review</T>
          <T k="small">{output.review.explanation}</T>
          {output.review.adherence != null ? <Pill text={`Meals on plan ${Math.round(output.review.adherence * 100)}%`} color={output.review.adherence >= 0.8 ? C.accent : C.yellow} /> : null}
        </Card>
      ) : null}
    </Screen>
  );
}
