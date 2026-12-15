import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { RUN_WARMUP, evaluateGoal, getExercise, planSession, type PlannedDay, type Readiness } from '@/engine';
import { useEngine } from '@/state/engine';
import { getCheckIn, getFlag, getGoalCycle, saveCheckIn, setFlag, startSession, today, type GoalCycleRecord, type Variant } from '@/data/repo';
import { backupAgeDays } from '@/integrations/autobackup';
import { Btn, Card, Chip, Divider, ErrorState, Loading, Pill, ProgressBar, Row, Screen, T } from '@/ui/kit';
import { C, readinessColor } from '@/ui/theme';
import { dayLabel, dayMonth, prescriptionLine, supersetLabel } from '@/ui/format';

export default function TodayScreen() {
  const db = useSQLiteContext();
  const { output, input, active, refresh, error } = useEngine();
  const [express, setExpress] = useState(false);
  const [busy, setBusy] = useState(false);
  const [showList, setShowList] = useState(false);
  const [rating, setRating] = useState<Readiness | null>(null);
  const [goals, setGoals] = useState<GoalCycleRecord | null>(null);
  const [backup, setBackup] = useState<{ dir: boolean; age: number | null; restoreDismissed: boolean }>({ dir: true, age: 0, restoreDismissed: true });
  const cycleIndex = output?.goalCycle.index;

  useFocusEffect(
    useCallback(() => {
      refresh();
      getCheckIn(db, today()).then((c) => setRating(c?.readiness ?? null));
      (async () => {
        setBackup({ dir: !!(await getFlag(db, 'backupDir')), age: await backupAgeDays(db), restoreDismissed: !!(await getFlag(db, 'restoreDismissed')) });
        if (cycleIndex != null) setGoals(await getGoalCycle(db, cycleIndex));
      })();
    }, [db, refresh, cycleIndex]),
  );

  if (error) return <ErrorState message={error} onRetry={refresh} />;
  if (!output || !input) return <Loading />;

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

  const canStart = day.slot.kind === 'gym' && !!session && !doneToday && !active;
  const footer = active ? (
    <Btn title="Resume workout" onPress={() => router.push({ pathname: '/workout/[id]', params: { id: active.id } })} />
  ) : canStart ? (
    <Btn title={`Start ${session!.name} · ${session!.estimatedMinutes} min`} disabled={busy} onPress={() => begin('live')} />
  ) : day.slot.kind === 'run' && day.run && !doneToday ? (
    <Btn title={`Log ${day.run.distanceKm} km run`} onPress={() => router.push({ pathname: '/run-log', params: { date: day.date, type: day.run!.runType, km: String(day.run!.distanceKm) } })} />
  ) : undefined;

  return (
    <Screen footer={footer}>
      <Row style={{ justifyContent: 'space-between' }}>
        <View>
          <T k="label">{dayLabel(day.date)}</T>
          <T k="h1">Today</T>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <Pill text={`Week ${output.programWeek}`} color={C.blue} />
          {output.deload ? <Pill text="Deload week" color={C.yellow} /> : null}
        </View>
      </Row>

      {!backup.restoreDismissed && input.sessions.length === 0 && input.checkIns.length === 0 ? (
        <Card accent={C.blue}>
          <T k="h3">New phone or reinstall?</T>
          <T k="muted">Restore your backup in Coach → Import backup. Otherwise start fresh.</T>
          <Row>
            <Btn small kind="secondary" title="Restore backup" onPress={() => router.push('/settings')} />
            <Btn small kind="ghost" title="Start fresh" onPress={async () => {
              await setFlag(db, 'restoreDismissed', '1');
              setBackup({ ...backup, restoreDismissed: true });
            }} />
          </Row>
        </Card>
      ) : null}

      {input.sessions.length > 3 && (!backup.dir || (backup.age ?? 99) > 14) ? (
        <Card accent={C.yellow}>
          <T k="h3">{backup.dir ? `Last backup ${backup.age ?? '?'} days ago` : 'No automatic backup yet'}</T>
          <T k="muted">Your data lives only on this phone. Set a weekly backup folder.</T>
          <Btn small kind="secondary" title="Set up backup" onPress={() => router.push('/connections')} />
        </Card>
      ) : null}

      {output.testWeek ? (
        <Card accent={C.blue}>
          <T k="h3">Test week</T>
          <T k="muted">Light sessions. Log max push-ups, max pull-ups, a 5 km time trial, dead hang, full measurements and photos.</T>
          <Btn small kind="secondary" title="Log benchmarks" onPress={() => router.push('/measure')} />
        </Card>
      ) : null}

      {output.paused ? (
        <Card accent={C.red}>
          <T k="h3" color={C.red}>Training paused</T>
          <T>{output.paused.reason}</T>
        </Card>
      ) : null}

      {active ? (
        <Card accent={C.blue}>
          <T k="h3">Workout in progress</T>
          <T k="muted">Saved set by set. Resume below where you left off.</T>
        </Card>
      ) : null}

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <T k="h3">How do you feel?</T>
          {rd ? <Pill text={`Readiness ${rd.score}`} color={readinessColor[rd.color]} /> : null}
        </Row>
        <Row>
          {(['green', 'yellow', 'red'] as const).map((r) => (
            <Chip key={r} label={{ green: 'Good', yellow: 'So-so', red: 'Rough' }[r]} selected={rating === r} color={readinessColor[r]} onPress={() => quickRate(r)} />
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
          <Pressable accessibilityRole="button" onPress={() => setShowList(!showList)}>
            <T k="small" color={C.blue}>
              {session.exercises.length} exercises · {showList ? 'hide list ▲' : 'show list ▼'}
            </T>
          </Pressable>
          {showList
            ? session.exercises.map((e) => (
                <View key={e.slotExerciseId} style={{ gap: 2 }}>
                  <T k="small" style={{ fontWeight: '700' }}>
                    {e.supersetGroup ? `${supersetLabel(session.exercises, e.supersetGroup)} · ` : ''}
                    {getExercise(e.exerciseId).name}
                  </T>
                  <T k="muted">{prescriptionLine(e)}</T>
                </View>
              ))
            : null}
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
                <Chip label="Express · 35 min" selected={express} onPress={() => setExpress(!express)} />
              </Row>
              <Btn kind="secondary" title="Log after workout" disabled={busy} onPress={() => begin('after')} />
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
          <Btn kind="secondary" title={doneToday ? 'Log another run' : 'Log run'} onPress={() => router.push({ pathname: '/run-log', params: { date: day.date, type: day.run!.runType, km: String(day.run!.distanceKm) } })} />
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
        <Btn small kind="secondary" title="Open meal plan" onPress={() => router.push('/food')} />
      </Card>

      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <T k="label">Bi-weekly goals</T>
          <T k="muted">until {dayMonth(output.goalCycle.end)}</T>
        </Row>
        {goals ? (
          goals.goals.map((g) => {
            const p = evaluateGoal(g, input, output.goalCycle.start, output.goalCycle.end, goals.done.includes(g.id));
            return (
              <View key={g.id} style={{ gap: 4 }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <T k="small" style={{ flex: 1 }}>{g.title}</T>
                  <T k="muted">{p.paused ? 'paused' : p.label}</T>
                </Row>
                <ProgressBar progress={p.progress} color={p.hit ? C.accent : p.paused ? C.yellow : C.blue} />
              </View>
            );
          })
        ) : (
          <T k="muted">{output.goalCycle.proposed.length} goals proposed for this cycle.</T>
        )}
        <Btn small kind="secondary" title={goals ? 'Open goals' : 'Review and accept goals'} onPress={() => router.push('/goals')} />
      </Card>

      <Btn kind="ghost" title="Missed a session? Adjust the week" onPress={() => router.push('/reschedule')} />
    </Screen>
  );
}
