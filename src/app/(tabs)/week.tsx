import { useCallback } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { getExercise, TEMPLATES } from '@/engine';
import { useEngine } from '@/state/engine';
import { Card, Pill, Row, Screen, T } from '@/ui/kit';
import { C } from '@/ui/theme';
import { dayLabel, prescriptionLine } from '@/ui/format';

const STATUS_COLOR = { done: C.accent, missed: C.red, skipped: C.dim, today: C.blue, planned: C.muted } as const;

export default function WeekScreen() {
  const { output, refresh } = useEngine();
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );
  if (!output) return <Screen><T>Loading…</T></Screen>;
  return (
    <Screen>
      <T k="h1">This week</T>
      <T k="muted">
        Program week {output.programWeek} · block {output.block}, week {output.blockWeek}
        {output.deload ? ' · deload' : ''}. Only the next 7 days are fixed; the plan is rebuilt from your logs.
      </T>
      {output.week.map((d) => (
        <Card key={d.date} accent={STATUS_COLOR[d.status]}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T k="h3">
              {dayLabel(d.date)} ·{' '}
              {d.slot.kind === 'rest' ? 'Rest' : d.slot.kind === 'gym' ? TEMPLATES[d.slot.templateId].name : `${d.slot.runType[0].toUpperCase()}${d.slot.runType.slice(1)} run`}
            </T>
            <Pill text={d.status} color={STATUS_COLOR[d.status]} />
          </Row>
          {d.session && d.status !== 'done' ? (
            <View style={{ gap: 2 }}>
              {d.session.exercises.map((e) => (
                <T key={e.slotExerciseId} k="muted">
                  {getExercise(e.exerciseId).name}: {prescriptionLine(e)}
                </T>
              ))}
              <T k="muted">~{d.session.estimatedMinutes} min</T>
            </View>
          ) : null}
          {d.run && d.status !== 'done' ? <T k="muted">{d.run.distanceKm} km{d.run.runWalk ? ' (run-walk OK)' : ''}. {d.run.note}</T> : null}
          <T k="muted">
            {d.kcalTarget} kcal · {d.proteinTarget} g protein
          </T>
        </Card>
      ))}
    </Screen>
  );
}
