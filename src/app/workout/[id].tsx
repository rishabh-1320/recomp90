import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, View } from 'react-native';
import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { describePlates, getExercise, planSession, swapOptions, type PlannedExercise, type PlannedSession } from '@/engine';
import { loadStep } from '@/engine/models/progression';
import {
  addSet,
  completeSession,
  deleteSet,
  discardSession,
  getSession,
  getSets,
  swapExercise,
  updateSet,
  markFailureTest,
  type SessionRow,
  type SetRow,
} from '@/data/repo';
import { useEngine } from '@/state/engine';
import { Btn, Card, Chip, Divider, Pill, Row, Screen, Stepper, T } from '@/ui/kit';
import { C, S } from '@/ui/theme';
import { kg, loadLabel, mmss, prescriptionLine } from '@/ui/format';

const KEEP_AWAKE_TAG = 'workout';
const nowMs = () => Date.now();

export default function WorkoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { input, refresh } = useEngine();
  const [session, setSession] = useState<SessionRow | null>(null);
  const [sets, setSets] = useState<SetRow[]>([]);
  const [restEnd, setRestEnd] = useState<number | null>(null);
  const [now, setNow] = useState(nowMs);
  const [awake, setAwake] = useState(true);
  const [rpe, setRpe] = useState<number | null>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const [openSwap, setOpenSwap] = useState<number | null>(null);
  const [painFor, setPainFor] = useState<number | null>(null);
  const alerted = useRef(false);

  const load = useCallback(async () => {
    const s = await getSession(db, id);
    setSession(s);
    setSets(await getSets(db, id));
    if (s && duration == null) setDuration(s.variant === 'after' ? (s.plan ? (JSON.parse(s.plan) as PlannedSession).estimatedMinutes : 55) : null);
  }, [db, id, duration]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const plan = useMemo<PlannedSession | null>(() => (session?.plan ? JSON.parse(session.plan) : null), [session]);
  const live = session?.variant === 'live';

  // Keep screen awake during live sessions (toggle).
  useEffect(() => {
    if (live && awake) activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
    else deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
    return () => {
      deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
    };
  }, [live, awake]);

  // Rest timer uses a wall-clock end timestamp, so it stays correct after the screen locks.
  useEffect(() => {
    if (!restEnd) return;
    alerted.current = false;
    const t = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= restEnd && !alerted.current) {
        alerted.current = true;
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
    }, 250);
    return () => clearInterval(t);
  }, [restEnd]);

  const groups = useMemo(() => {
    const m = new Map<number, SetRow[]>();
    for (const s of sets) m.set(s.ord, [...(m.get(s.ord) ?? []), s]);
    return [...m.entries()].sort((a, b) => a[0] - b[0]);
  }, [sets]);

  if (!session || !plan) return <Screen><ActivityIndicator color={C.accent} /></Screen>;

  const patch = async (row: SetRow, p: Partial<SetRow>) => {
    setSets((xs) => xs.map((x) => (x.id === row.id ? { ...x, ...p } : x)));
    await updateSet(db, row.id, p);
  };

  const markDone = async (row: SetRow, pe: PlannedExercise | undefined) => {
    const done = row.done ? 0 : 1;
    await patch(row, { done, rir: row.rir ?? (done ? pe?.targetRir ?? 2 : null) });
    if (done && live && pe) {
      // Superset: rest only after the last exercise of the pair.
      const group = pe.supersetGroup ? plan.exercises.filter((e) => e.supersetGroup === pe.supersetGroup) : [pe];
      const isLastOfGroup = group[group.length - 1].slotExerciseId === pe.slotExerciseId;
      if (isLastOfGroup) setRestEnd(nowMs() + pe.restSec * 1000);
    }
  };

  const doSwap = async (ord: number, newId: string) => {
    if (!input || !plan.templateId) return;
    const pe = plan.exercises[ord];
    const re = planSession(input, { date: plan.date, templateId: plan.templateId, mode: plan.mode === 'express' ? 'express' : 'standard', swaps: { [pe.slotExerciseId]: newId } });
    const np = re.exercises.find((e) => e.slotExerciseId === pe.slotExerciseId);
    await swapExercise(db, id, ord, newId, np?.loadKg ?? getExercise(newId).startLoad, np?.targetReps ?? pe.targetReps, live);
    setOpenSwap(null);
    setPainFor(null);
    await load();
  };

  const finish = async () => {
    const doneCount = sets.filter((s) => s.done).length;
    if (!doneCount) {
      Alert.alert('No sets done', 'Mark at least one set as done, or discard the workout.');
      return;
    }
    if (rpe == null) {
      Alert.alert('Session effort', 'Pick how hard the whole session felt (1 to 10).');
      return;
    }
    const mins = live ? Math.max(1, Math.round((Date.now() - new Date(session.started_at).getTime()) / 60000)) : (duration ?? 55);
    await completeSession(db, id, { sessionRpe: rpe, durationMin: mins });
    await refresh();
    router.back();
  };

  const discard = () =>
    Alert.alert('Discard workout?', 'All sets logged in this session will be deleted.', [
      { text: 'Keep', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: async () => {
          await discardSession(db, id);
          await refresh();
          router.back();
        },
      },
    ]);

  const restLeft = restEnd ? restEnd - now : 0;

  return (
    <>
      <Stack.Screen options={{ title: plan.name }} />
      <Screen edges={['bottom']}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Pill text={live ? 'Live logging' : 'Logging after workout'} color={live ? C.accent : C.blue} />
          {live ? <Chip label={awake ? 'Screen on' : 'Screen can sleep'} selected={awake} onPress={() => setAwake(!awake)} /> : null}
        </Row>
        {!live ? <T k="muted">Every set is prefilled as planned. Change only what went differently, or untick sets you skipped.</T> : null}

        {restEnd && restLeft > -30000 ? (
          <Card accent={restLeft > 0 ? C.yellow : C.accent}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T k="h2">{restLeft > 0 ? `Rest ${mmss(restLeft)}` : 'Go!'}</T>
              <Row>
                <Btn small kind="secondary" title="+15 s" onPress={() => setRestEnd((restEnd ?? Date.now()) + 15000)} />
                <Btn small kind="ghost" title="Skip" onPress={() => setRestEnd(null)} />
              </Row>
            </Row>
          </Card>
        ) : null}

        {groups.map(([ord, rows]) => {
          const pe = plan.exercises[ord];
          const exId = rows[0].exercise_id;
          const ex = getExercise(exId);
          const swapped = exId !== (pe?.exerciseId ?? exId);
          const step = loadStep(ex);
          const opts = swapOptions(pe?.slotExerciseId ?? exId);
          return (
            <Card key={ord}>
              <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <View style={{ flex: 1 }}>
                  {pe?.supersetGroup ? <T k="label">Superset {pe.supersetGroup}</T> : null}
                  <T k="h3">{ex.name}</T>
                </View>
                <Row gap={S.xs}>
                  <Btn small kind="ghost" title="Swap" onPress={() => setOpenSwap(openSwap === ord ? null : ord)} />
                  <Btn small kind="ghost" title="Pain?" onPress={() => setPainFor(painFor === ord ? null : ord)} />
                </Row>
              </Row>
              {pe && !swapped ? <T k="muted">{prescriptionLine(pe)}</T> : null}
              {pe?.note ? <T k="muted">{pe.note}</T> : null}
              {ex.cue ? <T k="small" color={C.blue}>Cue: {ex.cue}</T> : null}
              {pe?.last?.length && !swapped ? (
                <T k="muted">Last: {pe.last.map((l) => `${l.weightKg}×${l.reps}${l.rir != null ? ` @${l.rir}` : ''}`).join(', ')}</T>
              ) : null}
              {pe?.warmups.length && live ? <T k="muted">Warm-up: {pe.warmups.map((w) => `${kg(w.weightKg)} × ${w.reps}`).join(', ')}, rest 60 s</T> : null}
              {ex.loadType === 'barbell' ? <T k="small" color={C.orange}>Plates: {describePlates(rows[0].weight_kg)}</T> : null}

              {openSwap === ord ? (
                <View style={{ gap: S.xs }}>
                  <T k="label">Busy gym (Tier 1)</T>
                  <Row style={{ flexWrap: 'wrap' }}>
                    {opts.tier1.map((o) => (
                      <Chip key={o.id} label={o.name} onPress={() => doSwap(ord, o.id)} />
                    ))}
                  </Row>
                  <T k="label">Dumbbell / hotel (Tier 2)</T>
                  <Row style={{ flexWrap: 'wrap' }}>
                    {opts.tier2.map((o) => (
                      <Chip key={o.id} label={o.name} onPress={() => doSwap(ord, o.id)} />
                    ))}
                  </Row>
                  {swapped ? <Chip label={`Back to ${getExercise(pe!.exerciseId).name}`} onPress={() => doSwap(ord, pe!.exerciseId)} /> : null}
                  <T k="muted">This session only. Your template stays the same.</T>
                </View>
              ) : null}

              {painFor === ord ? (
                <Card style={{ backgroundColor: C.cardAlt }}>
                  <T k="h3">Soreness or pain?</T>
                  <T k="small">Dull, even ache in the muscle that eases after warming up is normal soreness. Safe to train.</T>
                  <T k="small" color={C.red}>Sharp, one-sided or joint pain (shin, lower back, front of shoulder) is a red flag. Stop this exercise now.</T>
                  <Row style={{ flexWrap: 'wrap' }}>
                    <Btn
                      small
                      kind="danger"
                      title="Sharp pain: flag and swap"
                      onPress={async () => {
                        const target = [...rows].reverse().find((r) => r.done) ?? rows[0];
                        await patch(target, { pain_flag: 1 });
                        for (const r of rows) if (!r.done && r.id !== target.id) await deleteSet(db, r.id);
                        setOpenSwap(ord);
                        setPainFor(null);
                        await load();
                      }}
                    />
                    <Btn small kind="secondary" title="Just soreness" onPress={() => setPainFor(null)} />
                  </Row>
                  <T k="muted">A flagged exercise is swapped automatically for the next 2 weeks.</T>
                </Card>
              ) : null}

              <Divider />
              {rows.map((r) => (
                <View key={r.id} style={{ gap: S.xs, opacity: r.done || live ? 1 : 0.5, paddingVertical: S.xs }}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <T k="label">
                      Set {r.set_no}
                      {r.pain_flag ? '  · pain' : ''}
                    </T>
                    <Row gap={S.xs}>
                      <Pressable onPress={() => deleteSet(db, r.id).then(load)}>
                        <T k="muted">Remove</T>
                      </Pressable>
                    </Row>
                  </Row>
                  <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
                    {ex.loadType === 'bodyweight' ? (
                      <T k="muted">Bodyweight</T>
                    ) : (
                      <Stepper value={r.weight_kg} step={step} onChange={(v) => patch(r, { weight_kg: v })} unit={ex.loadType === 'assisted' ? 'kg assist' : ex.perHand ? 'kg each' : 'kg'} />
                    )}
                    <Stepper value={r.reps} step={1} onChange={(v) => patch(r, { reps: Math.round(v) })} unit="reps" />
                  </Row>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Row gap={S.xs}>
                      <T k="label">RIR</T>
                      {[0, 1, 2, 3, 4].map((n) => (
                        <Chip key={n} label={n === 4 ? '4+' : String(n)} selected={r.rir === n} onPress={() => patch(r, { rir: n })} />
                      ))}
                    </Row>
                  </Row>
                  {live && ex.loadType !== 'barbell' && ex.loadType !== 'bodyweight' && r.id === rows[rows.length - 1].id ? (
                    <View style={{ gap: 2 }}>
                      <Chip
                        label={r.failure_test ? `Failure test: predicted ${r.predicted_reps} reps` : 'Calibrate: take this set to failure'}
                        selected={!!r.failure_test}
                        onPress={async () => {
                          const predicted = r.failure_test ? null : r.reps + (r.rir ?? 2);
                          setSets((xs) => xs.map((x) => (x.id === r.id ? { ...x, failure_test: predicted == null ? 0 : 1, predicted_reps: predicted } : x)));
                          await markFailureTest(db, r.id, predicted);
                          if (predicted != null) await patch(r, { rir: 0 });
                        }}
                      />
                      {r.failure_test ? <T k="muted">Do as many clean reps as you can, then log the real count. The coach learns how accurate your RIR guesses are.</T> : null}
                    </View>
                  ) : null}
                  <Btn
                    small
                    kind={r.done ? 'secondary' : 'primary'}
                    title={r.done ? (live ? '✓ Done (tap to undo)' : '✓ Done (tap if skipped)') : live ? 'Done' : 'Skipped (tap if done)'}
                    onPress={() => markDone(r, pe)}
                  />
                </View>
              ))}
              <Btn small kind="ghost" title="+ Add set" onPress={() => addSet(db, id, rows[rows.length - 1], !live).then(load)} />
              {!swapped && pe ? <T k="muted">Planned load: {loadLabel(pe)}</T> : null}
            </Card>
          );
        })}

        <Card>
          <T k="h3">Finish</T>
          <T k="label">How hard was the whole session? (1–10)</T>
          <Row style={{ flexWrap: 'wrap' }}>
            {[...Array(10)].map((_, i) => (
              <Chip key={i} label={String(i + 1)} selected={rpe === i + 1} onPress={() => setRpe(i + 1)} />
            ))}
          </Row>
          {!live ? (
            <>
              <T k="label">Duration</T>
              <Stepper value={duration ?? 55} step={5} min={5} onChange={setDuration} unit="min" />
            </>
          ) : null}
          <Btn title="Save workout" onPress={finish} />
          <Btn kind="ghost" title="Discard" onPress={discard} />
        </Card>
      </Screen>
    </>
  );
}
