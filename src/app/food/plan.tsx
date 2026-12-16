import { useState } from 'react';
import { Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SLOT_INFO, SLOT_ROLE, DIET_MODE_LABEL } from '@/engine';
import { today } from '@/data/repo';
import { useFoodDay } from '@/state/foodDay';
import { waterTarget } from '@/state/today';
import { Card, Loading, Num, PageHeader, Screen, Seg, Sep, T, Title } from '@/ui/kit';
import { C, F } from '@/ui/theme';

type Kind = 'gym' | 'run' | 'rest';

/** Meal plan: why these targets (by day type) and what each meal is for. */
export default function MealPlanScreen() {
  const p = useLocalSearchParams<{ date?: string; tab?: string }>();
  const date = p.date ?? today();
  const { engine, built } = useFoodDay(date);
  const [tab, setTab] = useState<'why' | 'meals'>(p.tab === 'meals' ? 'meals' : 'why');
  const [kind, setKind] = useState<Kind | null>(null);
  if (!built || !engine.output || !engine.input) return <Loading />;
  const { plan } = built;
  const e = engine.output.energy;
  const prof = engine.input.profile;
  const k = kind ?? built.dayKind;
  const base = plan.targetKcal - (built.dayKind === 'run' ? prof.runDayCarbBumpKcal : 0);
  const kcal = base + (k === 'run' ? prof.runDayCarbBumpKcal : 0);
  const deficit = Math.round(e.tdee - base);
  const perKg = e.trendKg > 0 ? (plan.proteinTarget / e.trendKg).toFixed(1) : '1.7';
  const lossKg = Math.round(prof.startWeightKg * prof.lossRatePerWeek * 10) / 10;

  const rows: { label: string; value: string; unit: string; color: string; why: string }[] = [
    { label: 'Calories', value: kcal.toLocaleString('en-IN'), unit: 'kcal', color: C.violet, why: `About ${Math.max(0, deficit)} below what you burn. Loses ~${lossKg} kg a week.${k === 'run' ? ` +${prof.runDayCarbBumpKcal} kcal of carbs fuel the run.` : ''}` },
    { label: 'Protein', value: String(plan.proteinTarget), unit: 'g', color: C.accent, why: `${perKg} g per kg of body weight. Protects muscle while losing fat.` },
    { label: 'Fibre', value: '25–30', unit: 'g', color: C.blue, why: 'Keeps you full and digestion steady. From dal, veg, fruit, oats.' },
    { label: 'Water', value: waterTarget(k).toFixed(1), unit: 'L', color: C.blue, why: `${k === 'run' ? 'More on run days. ' : ''}Helps training and appetite.` },
  ];

  return (
    <Screen header={<PageHeader action="Edit plan" onAction={() => router.push('/profile')} />}>
      <Title eyebrow={`${DIET_MODE_LABEL[built.mode]} · Indian home food`} title={tab === 'why' ? 'Your meal plan' : 'Your 6 meals'} />
      <Seg
        value={tab}
        onChange={setTab}
        options={[
          { value: 'why', label: 'Why these targets' },
          { value: 'meals', label: 'What each meal is for' },
        ]}
      />
      {tab === 'why' ? (
        <>
          <Card title="The idea">
            <T k="small">Eat a little less than you burn to lose fat. Eat lots of protein to keep and build muscle. Time carbs around training.</T>
          </Card>
          <Seg
            value={k}
            onChange={setKind}
            options={[
              { value: 'gym', label: 'Gym day' },
              { value: 'run', label: 'Run day' },
              { value: 'rest', label: 'Rest day' },
            ]}
          />
          <Card pad={false}>
            {rows.map((r, i) => (
              <View key={r.label}>
                {i ? <Sep /> : null}
                <View style={{ paddingHorizontal: 20, paddingVertical: 14, gap: 4 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
                    <Text style={{ color: C.soft, fontFamily: F.medium, fontSize: 14 }}>{r.label}</Text>
                    <Num value={r.value} unit={r.unit} size={20} color={r.color} unitSize={13} />
                  </View>
                  <T k="muted">{r.why}</T>
                </View>
              </View>
            ))}
          </Card>
          <T k="muted">{e.explanation}</T>
        </>
      ) : (
        <Card pad={false}>
          {plan.meals.map((m, i) => (
            <View key={m.slot}>
              {i ? <Sep /> : null}
              <View style={{ paddingHorizontal: 20, paddingVertical: 14, gap: 3 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Text style={{ color: C.text, fontFamily: F.semi, fontSize: 15 }}>{SLOT_INFO[m.slot].label}</Text>
                  <Text style={{ color: C.muted, fontFamily: F.medium, fontSize: 13 }}>{SLOT_INFO[m.slot].time.replace(/\s*(AM|PM)/, '')}</Text>
                </View>
                <Text style={{ color: C.tealLight, fontFamily: F.medium, fontSize: 13 }}>{SLOT_ROLE[m.slot]}</Text>
                <T k="small">{m.item.name}</T>
                <T k="muted">
                  {Math.round(m.kcal)} kcal · {Math.round(m.protein)} g protein
                </T>
              </View>
            </View>
          ))}
        </Card>
      )}
    </Screen>
  );
}
