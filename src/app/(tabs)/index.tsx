import { useCallback, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { GYM_WARMUP, RUN_WARMUP, getExercise, planSession, type PlannedDay, type Readiness } from '@/engine';
import { useEngine } from '@/state/engine';
import { getCheckIn, saveCheckIn, startSession, today, type Variant } from '@/data/repo';
import { Btn, Card, Chip, Divider, Pill, Row, Screen, T } from '@/ui/kit';
import { C, readinessColor, S } from '@/ui/theme';
import { dayLabel, prescriptionLine } from '@/ui/format';

export default function TodayScreen() {
  const db = useSQLiteContext();
  const { output, input, active, refresh, error } = useEngine();
  const [express, setExpress] = useState(false);
  const [busy, setBusy] = useState(false);
  const [rating, setRating] = useState<Readiness | null>(null);

  useFocusEffect(
    useCallback(() => {
      refresh();
      getCheckIn(db, today()).then((c) => setRating(c?.readiness ?? null));
    }, [db, refresh]),
  );

  if (error) return <Screen><T color={C.red}>{error}</T></Screen>;
  if (!output || !input) return <Screen><ActivityIndicator color={C.accent} /></Screen>;

  const day = output.week.find((d) => d.date === output.today) as PlannedDay;
  const doneToday = day.status === 'done';

  const begin = async (variant: Variant) => {
    if (!day.session || day.slot.kind !== 'gym') return;
    setBusy(true);
    try {
      const plan = express ? planSession(input, { date: day.date, templateId: day.slot.templateId, mode: 'express' }) : day.session;
      const ci = await getCheckIn(db, today());
      const id = await startSession(db, plan, variant, ci ? { rating: ci.readiness, sleepHours: ci.sleepHours, energy: ci.energy, soreness: ci.soreness } : undefined);
      await refresh();
      router.push({ pathname: '/workout/[id]', params: { id } });
    } finally {
      setBusy(false);
    }
  };

  const quickRate = async (r: Readiness) => {
    setRating(r);
    await saveCheckIn(db, { date: today(), readiness: r });
    await refresh();
  };

  const session = day.session && express && day.slot.kind === 'gym' ? planSession(input, { date: day.date, templateId: day.slot.templateId, mode: 'express' }) : day.session;
  const rd = output.readinessToday;

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between' }}>
        <View>
          <T k="label">{dayLabel(day.date)}</T>
          <T k="h1">Today</T>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <Pill text={`Week ${output.programWeek}`} color={C.blue} />
          {output.deload ? <Pill text="Deload" color={C.yellow} /> : <T k="muted">Block {output.block} · wk {output.blockWeek}</T>}
        </View>
      </Row>

      {output.paused ? (
        <Card accent={C.red}>
          <T k="h3" color={C.red}>Training paused</T>
          <T>{output.paused.reason}</T>
        </Card>
      ) : null}

      {active ? (
        <Card accent={C.blue}>
          <T k="h3">Workout in progress</T>
          <T k="muted">Saved set by set. Pick up where you left off.</T>
          <Btn title="Resume workout" onPress={() => router.push({ pathname: '/workout/[id]', params: { id: active.id } })} />
        </Card>
      ) : null}

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <T k="h3">How do you feel?</T>
          {rd ? <Pill text={`Readiness ${rd.score}`} color={readinessColor[rd.color]} /> : null}
        </Row>
        <Row>
          {(['green', 'yellow', 'red'] as const).map((r) => (
            <Chip key={r} label={r[0].toUpperCase() + r.slice(1)} selected={rating === r} color={readinessColor[r]} onPress={() => quickRate(r)} />
          ))}
        </Row>
        {rd?.reasons.length ? <T k="muted">{rd.reasons.join(' ')}</T> : null}
        <Btn kind="ghost" small title="Full check-in (weight, sleep, soreness)" onPress={() => router.push('/check-in')} />
      </Card>

      {day.slot.kind === 'gym' && session ? (
        <Card accent={doneToday ? C.accent : readinessColor[session.readiness]}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T k="h2">{session.name}</T>
            {doneToday ? <Pill text="Done" color={C.accent} /> : <T k="muted">~{session.estimatedMinutes} min</T>}
          </Row>
          {session.exercises.map((e) => (
            <View key={e.slotExerciseId} style={{ gap: 2 }}>
              <T k="small" style={{ fontWeight: '700' }}>
                {e.supersetGroup ? `${e.supersetGroup} · ` : ''}
                {getExercise(e.exerciseId).name}
              </T>
              <T k="muted">{prescriptionLine(e)}</T>
            </View>
          ))}
          {session.decisions.length ? (
            <>
              <Divider />
              <T k="label">Coach notes</T>
              {session.decisions.slice(0, 6).map((d, i) => (
                <T key={i} k="muted">• {d.explanation}</T>
              ))}
            </>
          ) : null}
          {!doneToday && !active ? (
            <>
              <Divider />
              <Row style={{ flexWrap: 'wrap' }}>
                <Chip label="Express 35 min" selected={express} onPress={() => setExpress(!express)} />
              </Row>
              <T k="label">5-min warm-up</T>
              {GYM_WARMUP.map((w) => (
                <T key={w} k="muted">• {w}</T>
              ))}
              <Row style={{ marginTop: S.sm }}>
                <Btn style={{ flex: 1 }} title="Start live" disabled={busy} onPress={() => begin('live')} />
                <Btn style={{ flex: 1 }} kind="secondary" title="Log after workout" disabled={busy} onPress={() => begin('after')} />
              </Row>
            </>
          ) : null}
        </Card>
      ) : null}

      {day.slot.kind === 'run' && day.run ? (
        <Card accent={doneToday ? C.accent : C.blue}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T k="h2">{day.run.runType === 'long' ? 'Long run' : day.run.runType === 'tempo' ? 'Tempo run' : 'Easy run'}</T>
            {doneToday ? <Pill text="Done" color={C.accent} /> : <T k="h3">{day.run.distanceKm} km</T>}
          </Row>
          <T k="muted">{day.run.note}</T>
          {day.run.runWalk ? <T k="muted">Run-walk is fine: 3 min easy jog, 1 min brisk walk. It does not count as failed.</T> : null}
          <T k="label">3-min pre-run warm-up</T>
          {RUN_WARMUP.map((w) => (
            <T key={w} k="muted">• {w}</T>
          ))}
          <Btn title={doneToday ? 'Log another run' : 'Log run'} onPress={() => router.push({ pathname: '/run-log', params: { date: day.date, type: day.run!.runType, km: String(day.run!.distanceKm) } })} />
        </Card>
      ) : null}

      {day.slot.kind === 'rest' ? (
        <Card accent={C.dim}>
          <T k="h2">Rest day</T>
          <T k="muted">Full recovery. No gym, no running. Creatine still counts today.</T>
        </Card>
      ) : null}

      <Card>
        <T k="label">Nutrition target</T>
        <Row style={{ justifyContent: 'space-between' }}>
          <T k="h3">{day.kcalTarget} kcal</T>
          <T k="h3">{day.proteinTarget} g protein</T>
        </Row>
        <T k="muted">{output.energy.explanation}</T>
        <Btn small kind="ghost" title="Open meal plan" onPress={() => router.push('/food')} />
      </Card>

      <Btn kind="ghost" title="Missed a session? Adjust the week" onPress={() => router.push('/reschedule')} />
    </Screen>
  );
}
