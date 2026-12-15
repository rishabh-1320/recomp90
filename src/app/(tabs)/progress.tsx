import { useCallback } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { VOLUME_RANGES, type Muscle } from '@/engine';
import { useEngine } from '@/state/engine';
import { Card, Pill, Row, Screen, T } from '@/ui/kit';
import { C } from '@/ui/theme';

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
  const { output, input, refresh } = useEngine();
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );
  if (!output || !input) return <Screen><T>Loading…</T></Screen>;

  const weights = input.checkIns.filter((c) => c.weightKg != null).map((c) => c.weightKg!);
  const e = output.energy;
  const lifts = [...output.lifts].sort((a, b) => (b.e1rm ?? 0) - (a.e1rm ?? 0));
  const muscles = Object.entries(VOLUME_RANGES) as [Muscle, { start: number; ceiling: number }][];

  return (
    <Screen>
      <T k="h1">Progress</T>

      <Card>
        <T k="label">Body weight</T>
        <Row style={{ justifyContent: 'space-between' }}>
          <T k="h2">{e.trendKg.toFixed(1)} kg trend</T>
          {e.weeklyRateKg != null ? <T k="muted">{e.weeklyRateKg > 0 ? '+' : ''}{e.weeklyRateKg.toFixed(2)} kg/week</T> : null}
        </Row>
        <Spark values={weights} color={C.blue} />
        <T k="muted">
          Burn estimate {e.tdee} kcal ({e.confidence} confidence, {e.phase}). Target {e.targetKcal} kcal on gym and rest days.
        </T>
      </Card>

      <Card>
        <T k="label">Strength (estimated 1-rep max)</T>
        {lifts.length === 0 ? <T k="muted">Log your first workout to see strength trends.</T> : null}
        {lifts.map((l) => (
          <View key={l.exerciseId} style={{ gap: 4, paddingVertical: 4 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T k="small" style={{ fontWeight: '700', flex: 1 }}>{l.name}</T>
              <T k="small">{l.e1rm ? `${l.e1rm.toFixed(1)} kg` : '–'}</T>
              <Pill text={l.status} color={STATUS_COLOR[l.status]} />
            </Row>
            <Spark values={l.points.map((p) => p.e1rm)} color={STATUS_COLOR[l.status]} />
          </View>
        ))}
        <T k="muted">Assisted pull-ups use body weight minus assistance, so losing weight raises this number too.</T>
      </Card>

      <Card>
        <T k="label">Hard sets this week vs target</T>
        {muscles.map(([m, r]) => {
          const v = output.weeklyHardSets[m] ?? 0;
          const pct = Math.min(1, v / r.ceiling);
          return (
            <View key={m} style={{ gap: 2 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <T k="small">{m}</T>
                <T k="muted">
                  {v} / {r.start}–{r.ceiling}
                </T>
              </Row>
              <View style={{ height: 6, backgroundColor: C.cardAlt, borderRadius: 3 }}>
                <View style={{ width: `${pct * 100}%`, height: 6, borderRadius: 3, backgroundColor: v >= r.start ? C.accent : C.yellow }} />
              </View>
            </View>
          );
        })}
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
