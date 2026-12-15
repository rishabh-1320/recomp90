import { useCallback } from 'react';
import { Alert, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { addDays, pullupCountdown, VOLUME_RANGES, weightTrend, type Muscle, type PlateauOffer } from '@/engine';
import { getProfile, recordDecisions, saveProfile } from '@/data/repo';
import { useEngine } from '@/state/engine';
import { Btn, Card, Loading, Pill, Row, Screen, T } from '@/ui/kit';
import { WeightChart } from '@/ui/WeightChart';
import { C, F } from '@/ui/theme';

const MUSCLE_NAME: Record<Muscle, string> = {
  lats: 'Lats', upperBack: 'Upper back', sideDelts: 'Side delts', frontDelts: 'Front delts', rearDelts: 'Rear delts',
  chest: 'Chest', upperChest: 'Upper chest', quads: 'Quads', hamstrings: 'Hamstrings', glutes: 'Glutes', biceps: 'Biceps',
  triceps: 'Triceps', forearms: 'Forearms', calves: 'Calves', abs: 'Abs', erectors: 'Lower back',
};

const STATUS_LABEL = { progressing: 'Climbing', steady: 'Steady', stalled: 'Stalled', regressing: 'Dropping', new: 'New' } as const;

const STATUS_COLOR = { progressing: C.accent, steady: C.blue, stalled: C.yellow, regressing: C.red, new: C.dim } as const;

/** Minimal bar sparkline (no chart library needed). */
function Spark({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2) return null;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  return (
    <Row gap={2} style={{ alignItems: 'flex-end', height: 40 }}>
      {values.slice(-24).map((v, i) => (
        <View key={i} style={{ width: 6, height: 6 + ((v - min) / span) * 34, backgroundColor: color, borderRadius: 2, opacity: 0.5 + (0.5 * i) / values.length }} />
      ))}
    </Row>
  );
}

export default function ProgressScreen() {
  const db = useSQLiteContext();
  const { output, input, refresh } = useEngine();
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );
  if (!output || !input) return <Loading />;

  const weights = input.checkIns.filter((c) => c.weightKg != null).map((c) => c.weightKg!);
  const e = output.energy;
  const lifts = [...output.lifts].sort((a, b) => (b.e1rm ?? 0) - (a.e1rm ?? 0));
  const muscles = Object.entries(VOLUME_RANGES) as [Muscle, { start: number; ceiling: number }][];
  const pullup = pullupCountdown(input.sessions, input.today);

  const applyPlateau = async (offer: PlateauOffer, opt: PlateauOffer['options'][number]) => {
    const p = await getProfile(db);
    const until = addDays(input.today, 21);
    if (opt.id === 'swap' && opt.swapTo) p.exerciseSwaps = { ...(p.exerciseSwaps ?? {}), [offer.exerciseId]: { exerciseId: opt.swapTo, until } };
    if (opt.id === 'pause') p.pausedReps = { ...(p.pausedReps ?? {}), [offer.exerciseId]: until };
    if (opt.id !== 'audit') await saveProfile(db, p);
    await recordDecisions(db, [{ ruleId: `plateau.${opt.id}`, tier: 7, date: input.today, target: offer.exerciseId, explanation: `${offer.name} stalled: ${opt.label}.` }], input.params.version);
    await refresh();
    if (opt.id === 'audit') Alert.alert('Check the basics', 'Look at the last 2 weeks: sleep under 7 h or protein under target on most days? Fix that first, then retry the same weight.');
  };

  return (
    <Screen>
      <T k="h1">Progress</T>

      <Card>
        <T k="label">Body weight</T>
        <Row style={{ justifyContent: 'space-between' }}>
          <T k="h2">{e.trendKg.toFixed(1)} kg trend</T>
          {e.weeklyRateKg != null ? <T k="muted">{e.weeklyRateKg > 0 ? '+' : ''}{e.weeklyRateKg.toFixed(2)} kg/week</T> : null}
        </Row>
        {weights.length >= 2 ? (
          <WeightChart points={weightTrend(input.checkIns, input.checkIns.find((c) => c.weightKg != null)!.date, input.today, input.profile.startWeightKg)} />
        ) : (
          <T k="muted">Weigh in on 2 mornings to see your trend chart.</T>
        )}
        <T k="muted">
          Burn estimate {e.tdee} kcal ({e.confidence} confidence, {e.phase}). Target {e.targetKcal} kcal on gym and rest days.
        </T>
      </Card>

      {output.plateaus.map((o) => (
        <Card key={o.exerciseId} accent={C.yellow}>
          <T k="h3">{o.name} has stalled</T>
          <T k="muted">No progress for 3 weeks and no fatigue signs. Pick one:</T>
          {o.options.map((opt) => (
            <View key={opt.id} style={{ gap: 2 }}>
              <Btn small kind={opt.id === 'swap' ? 'primary' : 'secondary'} title={opt.label} onPress={() => applyPlateau(o, opt)} />
              <T k="muted">{opt.detail}</T>
            </View>
          ))}
        </Card>
      ))}

      <Card>
        <T k="label">Measurements, photos & benchmarks</T>
        <T k="muted">Waist weekly. Full set and photos every 2 weeks. Benchmarks on Day 1 and in test weeks.</T>
        <Btn small kind="secondary" title="Open measurements" onPress={() => router.push('/measure')} />
        {pullup ? (
          <T k="small">
            Pull-up: {pullup.assistKg} kg assist left
            {pullup.weeksLeft ? `. At ${pullup.kgPerWeek} kg/week, first unassisted pull-up in ~${pullup.weeksLeft} weeks.` : '. Need 2+ weeks of data for an ETA.'}
          </T>
        ) : null}
      </Card>

      <Card>
        <T k="label">Strength (estimated 1-rep max)</T>
        {lifts.length === 0 ? <T k="muted">Log your first workout to see strength trends.</T> : null}
        {lifts.map((l) => (
          <View key={l.exerciseId} style={{ gap: 4, paddingVertical: 4 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T k="small" style={{ fontFamily: F.semi, flex: 1 }}>{l.name}</T>
              <T k="small">{l.e1rm ? `${l.e1rm.toFixed(1)} kg` : '–'}</T>
              <Pill text={STATUS_LABEL[l.status]} color={STATUS_COLOR[l.status]} />
            </Row>
            <Spark values={l.points.map((p) => p.e1rm)} color={STATUS_COLOR[l.status]} />
          </View>
        ))}
        <T k="muted">Assisted pull-ups use body weight minus assistance, so losing weight raises this number too.</T>
      </Card>

      <Card>
        <T k="label">Hard sets this week vs target</T>
        {Object.values(output.weeklyHardSets).every((v) => !v) ? (
          <T k="muted">No hard sets logged this week yet. Bars appear after your first workout.</T>
        ) : (
          muscles.map(([m, r]) => {
            const v = output.weeklyHardSets[m] ?? 0;
            const pct = Math.min(1, v / r.ceiling);
            return (
              <View key={m} style={{ gap: 2 }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <T k="small">{MUSCLE_NAME[m]}</T>
                  <T k="muted">
                    {v} of {r.start}–{r.ceiling} sets
                  </T>
                </Row>
                <View style={{ height: 6, backgroundColor: C.cardAlt, borderRadius: 3 }}>
                  <View style={{ width: `${pct * 100}%`, height: 6, borderRadius: 3, backgroundColor: v >= r.start ? C.accent : C.yellow }} />
                </View>
              </View>
            );
          })
        )}
      </Card>

      <Card>
        <T k="label">Training load</T>
        <T k="small">
          Acute {Math.round(output.load.acute)} · chronic {Math.round(output.load.chronic)} · ratio {output.load.ratio ? output.load.ratio.toFixed(2) : 'needs 3 weeks of data'}
        </T>
      </Card>
    </Screen>
  );
}
