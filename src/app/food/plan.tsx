import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { SLOT_INFO, SLOT_ROLE } from '@/engine';
import { today } from '@/data/repo';
import { planEntries } from '@/data/food';
import { useFoodDay } from '@/state/foodDay';
import { Card, Loading, Row, Screen, T } from '@/ui/kit';
import { itemsText } from '@/ui/FoodDay';
import { C, F, S } from '@/ui/theme';

export default function WhyTheseScreen() {
  const p = useLocalSearchParams<{ date?: string }>();
  const date = p.date ?? today();
  const { engine, built } = useFoodDay(date);
  if (!built || !engine.output || !engine.input) return <Loading />;
  const { plan, runDay } = built;
  const e = engine.output.energy;
  const prof = engine.input.profile;
  const perKg = e.trendKg > 0 ? (plan.proteinTarget / e.trendKg).toFixed(1) : null;

  return (
    <Screen edges={['bottom']}>
      <Card>
        <T k="label">Calories</T>
        <T style={{ fontFamily: F.head, fontSize: 28 }} color={C.violet}>{plan.targetKcal} kcal</T>
        <T>
          Your body burns about {Math.round(e.tdee)} kcal a day. The target sits below that so you lose about {Math.round(prof.lossRatePerWeek * 1000) / 10}% of body weight a week while keeping muscle.
        </T>
        {runDay ? <T k="muted">Run day: +{prof.runDayCarbBumpKcal} kcal of carbs to fuel the run.</T> : null}
        <T k="muted">{e.explanation}</T>
        <T k="muted">Confidence: {e.confidence}. It sharpens as you log weight and food.</T>
      </Card>
      <Card>
        <T k="label">Protein</T>
        <T style={{ fontFamily: F.head, fontSize: 28 }} color={C.accent}>{plan.proteinTarget} g</T>
        <T>{perKg ? `About ${perKg} g per kg of body weight. ` : ''}High protein keeps muscle while you lose fat and helps recovery after training.</T>
      </Card>
      <Card>
        <T k="label">Fibre</T>
        <T style={{ fontFamily: F.head, fontSize: 28 }} color={C.blue}>30 g</T>
        <T>Two bowls of sabzi or salad a day. Keeps you full and digestion steady on high protein.</T>
      </Card>
      <T k="label">Today&apos;s meals</T>
      <Card style={{ gap: 0, paddingVertical: S.sm }}>
        {plan.meals.map((m, i) => (
          <View key={m.slot} style={{ paddingVertical: S.md, borderTopWidth: i ? 1 : 0, borderTopColor: C.border, gap: 2 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T k="label">
                {SLOT_INFO[m.slot].time} · {SLOT_INFO[m.slot].label}
              </T>
              <T k="small" color={C.muted}>
                {m.kcal} kcal · {m.protein} g
              </T>
            </Row>
            <T style={{ fontFamily: F.semi }}>{m.item.name}</T>
            <T k="muted" style={{ fontSize: 13 }}>{SLOT_ROLE[m.slot]}. {itemsText(planEntries(date, m))}</T>
          </View>
        ))}
      </Card>
      {plan.notes.map((n) => (
        <T key={n} k="muted">• {n}</T>
      ))}
      <View>
        <T k="muted">Plan totals: {plan.plannedKcal} kcal, {plan.plannedProtein} g protein, including 80 kcal for cooking oil.</T>
      </View>
    </Screen>
  );
}
