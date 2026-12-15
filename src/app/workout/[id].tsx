import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { GYM_WARMUP, describePlates, getExercise, planSession, swapOptions, type PlannedExercise, type PlannedSession } from '@/engine';
import { loadStep } from '@/engine/models/progression';
import {
  addSet,
  completeSession,
  deleteSet,
  discardSession,
  getSession,
  getSets,
  markFailureTest,
  restoreSet,
  swapExercise,
  updateSet,
  type SessionRow,
  type SetRow,
} from '@/data/repo';
import { cancelRestAlert, scheduleRestAlert } from '@/integrations/reminders';
import { useEngine } from '@/state/engine';
import { Btn, Card, Chip, Divider, Pill, ProgressBar, Row, Stepper, T } from '@/ui/kit';
import { C, S, role } from '@/ui/theme';
import { kg, mmss, prescriptionLine, supersetLabel } from '@/ui/format';

const KEEP_AWAKE_TAG = 'workout';
const nowMs = () => Date.now();

interface Block {
  key: string;
  group?: string;
  ords: number[];
}

function unitFor(exId: string): string {
  const ex = getExercise(exId);
  return ex.loadType === 'assisted' ? 'kg assist' : ex.perHand ? 'kg each' : 'kg';
}

function setText(r: SetRow): string {
  const ex = getExercise(r.exercise_id);
  const load = ex.loadType === 'bodyweight' ? (r.weight_kg ? `BW+${r.weight_kg}` : 'BW') : `${r.weight_kg}`;
  return `${load}×${r.reps}${r.rir != null ? ` @${r.rir}` : ''}`;
}

export default function WorkoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { input, refresh } = useEngine();
  const scroll = useRef<ScrollViewInstance>(null);
  const [session, setSession] = useState<SessionRow | null>(null);
  const [sets, setSets] = useState<SetRow[]>([]);
  const [restEnd, setRestEnd] = useState<number | null>(null);
  const [now, setNow] = useState(nowMs);
  const [awake, setAwake] = useState(true);
  const [rpe, setRpe] = useState<number | null>(null);
  const [duration, setDuration] = useState<number | null>(null);
  const [openSwap, setOpenSwap] = useState<number | null>(null);
  const [painFor, setPainFor] = useState<number | null>(null);
  const [focusBlock, setFocusBlock] = useState<string | null>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [undo, setUndo] = useState<{ row: SetRow; until: number } | null>(null);
  const [warmDone, setWarmDone] = useState<boolean[]>(() => GYM_WARMUP.map(() => false));
  const [warmOpen, setWarmOpen] = useState(true);
  const alerted = useRef(false);
  const restAlertId = useRef<string | null>(null);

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

  useEffect(() => {
    if (live && awake) activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
    else deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
    return () => {
      deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
    };
  }, [live, awake]);

  // Wall-clock rest timer: stays correct after the screen locks. A local notification covers the locked phone.
  useEffect(() => {
    if (!restEnd && !undo) return;
    alerted.current = false;
    const t = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (restEnd && n >= restEnd && !alerted.current) {
        alerted.current = true;
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
    }, 250);
    return () => clearInterval(t);
  }, [restEnd, undo]);

  useEffect(() => () => void cancelRestAlert(restAlertId.current), []);

  const groups = useMemo(() => {
    const m = new Map<number, SetRow[]>();
    for (const s of sets) m.set(s.ord, [...(m.get(s.ord) ?? []), s]);
    return new Map([...m.entries()].sort((a, b) => a[0] - b[0]));
  }, [sets]);

  // Blocks: consecutive exercises with the same superset letter share one card.
  const blocks = useMemo<Block[]>(() => {
    const out: Block[] = [];
    for (const ord of groups.keys()) {
      const g = plan?.exercises[ord]?.supersetGroup;
      const last = out[out.length - 1];
      if (g && last?.group === g) last.ords.push(ord);
      else out.push({ key: `b${ord}`, group: g, ords: [ord] });
    }
    return out;
  }, [groups, plan]);

  // Live order: superset pairs alternate A1, A2, A1, A2…
  const queue = useMemo(() => {
    const q: SetRow[] = [];
    for (const b of blocks) {
      const rounds = Math.max(...b.ords.map((o) => groups.get(o)?.length ?? 0));
      for (let r = 0; r < rounds; r++) for (const o of b.ords) {
        const row = groups.get(o)?.[r];
        if (row) q.push(row);
      }
    }
    return q;
  }, [blocks, groups]);

  if (!session || !plan) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }}>
        <ActivityIndicator color={C.accent} style={{ marginTop: 40 }} />
      </SafeAreaView>
    );
  }

  const current = live ? queue.find((r) => !r.done) ?? null : null;
  const currentBlock = current ? blocks.find((b) => b.ords.includes(current.ord)) : undefined;
  const openKey = focusBlock ?? currentBlock?.key ?? null;
  const doneCount = sets.filter((s) => s.done).length;
  const exIndex = current ? [...groups.keys()].indexOf(current.ord) + 1 : groups.size;
  const curRows = current ? groups.get(current.ord) ?? [] : [];
  const nextAfter = (row: SetRow | null) => {
    if (!row) return null;
    const i = queue.findIndex((r) => r.id === row.id);
    return queue.slice(i + 1).find((r) => !r.done) ?? null;
  };

  const patch = async (row: SetRow, p: Partial<SetRow>) => {
    setSets((xs) => xs.map((x) => (x.id === row.id ? { ...x, ...p } : x)));
    await updateSet(db, row.id, p);
  };

  const startRest = async (sec: number, next: SetRow | null) => {
    await cancelRestAlert(restAlertId.current);
    setRestEnd(nowMs() + sec * 1000);
    const body = next ? `Next: ${getExercise(next.exercise_id).name}, ${setText(next).split(' @')[0]}` : 'Last set done. Finish and save.';
    restAlertId.current = await scheduleRestAlert(sec, body);
  };

  const stopRest = async () => {
    setRestEnd(null);
    await cancelRestAlert(restAlertId.current);
    restAlertId.current = null;
  };

  const markDone = async (row: SetRow) => {
    const pe = plan.exercises[row.ord] as PlannedExercise | undefined;
    const done = row.done ? 0 : 1;
    await patch(row, { done, rir: row.rir ?? (done ? pe?.targetRir ?? 2 : null) });
    setEditing(null);
    if (done && live && pe) {
      setFocusBlock(null);
      if (warmOpen) setWarmOpen(false);
      // Superset: rest only after the last exercise of the pair.
      const block = blocks.find((b) => b.ords.includes(row.ord));
      const isLastOfBlock = !block || block.ords[block.ords.length - 1] === row.ord;
      if (isLastOfBlock) await startRest(pe.restSec, nextAfter(row));
      else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
  };

  const remove = async (row: SetRow) => {
    await deleteSet(db, row.id);
    setUndo({ row, until: nowMs() + 6000 });
    setNow(nowMs());
    await load();
  };

  const undoRemove = async () => {
    if (!undo) return;
    await restoreSet(db, undo.row);
    setUndo(null);
    await load();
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
    if (!doneCount) {
      Alert.alert('No sets done', 'Mark at least one set as done, or discard the workout.');
      return;
    }
    if (rpe == null) {
      scroll.current?.scrollToEnd({ animated: true });
      Alert.alert('Session effort', 'Pick how hard the whole session felt (1 to 10), then save.');
      return;
    }
    const mins = live ? Math.max(1, Math.round((Date.now() - new Date(session.started_at).getTime()) / 60000)) : (duration ?? 55);
    await stopRest();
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
          await stopRest();
          await discardSession(db, id);
          await refresh();
          router.back();
        },
      },
    ]);

  const restLeft = restEnd ? restEnd - now : 0;
  const resting = live && restEnd != null && restLeft > -20000;
  const showUndo = undo && undo.until > now;

  // ---------- pieces ----------

  const setEditor = (r: SetRow, isCurrent: boolean) => {
    const ex = getExercise(r.exercise_id);
    const pe = plan.exercises[r.ord] as PlannedExercise | undefined;
    const rows = groups.get(r.ord) ?? [];
    const idx = rows.findIndex((x) => x.id === r.id);
    const last = pe?.last?.[idx] ?? pe?.last?.[pe.last.length - 1];
    const swapped = r.exercise_id !== (pe?.exerciseId ?? r.exercise_id);
    const beat = last && !swapped && (r.weight_kg > last.weightKg || (r.weight_kg === last.weightKg && r.reps > last.reps));
    return (
      <View key={r.id} style={{ gap: S.sm, paddingVertical: S.sm }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T k="h3">
            Set {r.set_no} of {rows.length}
            {r.pain_flag ? '  · pain' : ''}
          </T>
          {pe ? <T k="muted">aim {pe.targetReps} reps @ RIR {pe.targetRir}</T> : null}
        </Row>
        {last && !swapped ? (
          <T k="small" color={beat ? role.success : C.muted}>
            Last time {ex.loadType === 'bodyweight' ? '' : `${last.weightKg} kg `}× {last.reps}
            {beat ? '  ↑ beating it' : ''}
          </T>
        ) : null}
        <Row style={{ justifyContent: 'space-between', flexWrap: 'wrap', rowGap: S.sm }}>
          {ex.loadType === 'bodyweight' ? (
            <T k="muted">Bodyweight</T>
          ) : (
            <Stepper big value={r.weight_kg} step={loadStep(ex)} onChange={(v) => patch(r, { weight_kg: v })} unit={unitFor(r.exercise_id)} />
          )}
          <Stepper big value={r.reps} step={1} onChange={(v) => patch(r, { reps: Math.round(v) })} unit="reps" />
        </Row>
        <Row gap={S.xs} style={{ flexWrap: 'wrap' }}>
          <T k="label">Reps left (RIR)</T>
          {[0, 1, 2, 3, 4].map((n) => (
            <Chip key={n} label={n === 4 ? '4+' : String(n)} selected={r.rir === n} onPress={() => patch(r, { rir: n })} />
          ))}
        </Row>
        {ex.loadType === 'barbell' ? <T k="small" color={role.plates}>Plates per side: {describePlates(r.weight_kg)}</T> : null}
        {live && ex.loadType !== 'barbell' && ex.loadType !== 'bodyweight' && r.id === rows[rows.length - 1]?.id ? (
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
        {!isCurrent ? (
          <Row>
            <Btn small style={{ flex: 1 }} kind={r.done ? 'secondary' : 'primary'} title={r.done ? '✓ Done · tap to undo' : 'Mark done'} onPress={() => markDone(r)} />
            {editing === r.id ? <Btn small kind="ghost" title="Close" onPress={() => setEditing(null)} /> : null}
          </Row>
        ) : null}
      </View>
    );
  };

  const compactRow = (r: SetRow) => (
    <Pressable
      key={r.id}
      accessibilityRole="button"
      accessibilityHint="Tap to edit. Long-press to remove."
      onPress={() => setEditing(r.id)}
      onLongPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
        remove(r);
      }}
      style={({ pressed }) => ({ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, paddingHorizontal: S.sm, borderRadius: 8, backgroundColor: pressed ? C.cardAlt : 'transparent' })}>
      <T k="small" color={r.done ? C.text : C.dim}>
        Set {r.set_no} · {setText(r)}
        {r.pain_flag ? ' · pain' : ''}
      </T>
      <T k="small" color={r.done ? role.success : C.dim}>{r.done ? '✓' : live ? 'to do' : 'skipped'}</T>
    </Pressable>
  );

  const exerciseSection = (ord: number, labelIdx: number, blockSize: number) => {
    const rows = groups.get(ord) ?? [];
    if (!rows.length) return null;
    const pe = plan.exercises[ord] as PlannedExercise | undefined;
    const exId = rows[0].exercise_id;
    const ex = getExercise(exId);
    const swapped = exId !== (pe?.exerciseId ?? exId);
    const opts = swapOptions(pe?.slotExerciseId ?? exId);
    return (
      <View key={ord} style={{ gap: S.xs }}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            {blockSize > 1 && pe?.supersetGroup ? <T k="label">{`${supersetLabel(plan.exercises, pe.supersetGroup)} · ${labelIdx + 1} of ${blockSize}`}</T> : null}
            <T k="h3">{ex.name}</T>
          </View>
          <Row gap={S.xs}>
            <Btn small kind="ghost" title="Swap" onPress={() => setOpenSwap(openSwap === ord ? null : ord)} />
            <Btn small kind="ghost" title="Pain?" onPress={() => setPainFor(painFor === ord ? null : ord)} />
          </Row>
        </Row>
        {pe && !swapped ? <T k="muted">{prescriptionLine(pe)}</T> : null}
        {pe?.note ? <T k="muted">{pe.note}</T> : null}
        {ex.cue ? <T k="small" color={role.info}>Cue: {ex.cue}</T> : null}
        {pe?.warmups.length && live && !rows.some((r) => r.done) ? <T k="muted">Warm-up sets: {pe.warmups.map((w) => `${kg(w.weightKg)} × ${w.reps}`).join(', ')}, rest 60 s</T> : null}

        {openSwap === ord ? (
          <View style={{ gap: S.xs }}>
            <T k="label">Busy gym</T>
            <Row style={{ flexWrap: 'wrap' }}>
              {opts.tier1.map((o) => (
                <Chip key={o.id} label={o.name} onPress={() => doSwap(ord, o.id)} />
              ))}
            </Row>
            <T k="label">Dumbbells / hotel gym</T>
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
            <T k="small" color={role.danger}>Sharp, one-sided or joint pain (shin, lower back, front of shoulder) is a red flag. Stop this exercise now.</T>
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
        {rows.map((r) => (current?.id === r.id || editing === r.id ? setEditor(r, current?.id === r.id && !resting) : compactRow(r)))}
        <Row style={{ justifyContent: 'space-between' }}>
          <Btn small kind="ghost" title="+ Add set" onPress={() => addSet(db, id, rows[rows.length - 1], !live).then(load)} />
          <T k="muted">Long-press a set to remove it</T>
        </Row>
      </View>
    );
  };

  const collapsedBlock = (b: Block) => {
    const rows = b.ords.flatMap((o) => groups.get(o) ?? []);
    const done = rows.filter((r) => r.done).length;
    const names = b.ords.map((o) => getExercise(groups.get(o)?.[0]?.exercise_id ?? plan.exercises[o].exerciseId).name);
    const pe = plan.exercises[b.ords[0]];
    return (
      <Pressable key={b.key} accessibilityRole="button" onPress={() => setFocusBlock(b.key)}>
        <Card style={{ paddingVertical: S.md }} accent={done === rows.length && rows.length ? role.success : undefined}>
          <Row style={{ justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              {b.group ? <T k="label">{supersetLabel(plan.exercises, b.group)}</T> : null}
              <T k="h3" numberOfLines={2}>{names.join(' + ')}</T>
            </View>
            <T k="small" color={done === rows.length && rows.length ? role.success : C.muted}>
              {done}/{rows.length}
              {done === rows.length && rows.length ? ' ✓' : ''}
            </T>
          </Row>
          {done ? (
            <T k="muted" numberOfLines={2}>
              {rows.filter((r) => r.done).map(setText).join(' · ')}
            </T>
          ) : pe ? (
            <T k="muted" numberOfLines={1}>{prescriptionLine(pe)}</T>
          ) : null}
        </Card>
      </Pressable>
    );
  };

  // ---------- layout ----------

  const nextUp = resting ? queue.find((r) => !r.done) ?? null : null;

  return (
    <>
      <Stack.Screen options={{ title: plan.name }} />
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['bottom']}>
        <View style={{ paddingHorizontal: S.lg, paddingTop: S.sm, paddingBottom: S.sm, gap: S.xs, borderBottomWidth: 1, borderBottomColor: C.border }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T k="h3">{live ? (current ? `Exercise ${exIndex}/${groups.size} · Set ${current.set_no}/${curRows.length}` : 'All sets done') : 'Log after workout'}</T>
            {live ? <Chip label={awake ? 'Screen stays on' : 'Screen can sleep'} selected={awake} onPress={() => setAwake(!awake)} /> : <Pill text={`${doneCount}/${sets.length} sets`} color={C.muted} />}
          </Row>
          <ProgressBar progress={sets.length ? doneCount / sets.length : 0} color={role.success} />
        </View>

        <ScrollView ref={scroll} contentContainerStyle={{ padding: S.lg, gap: S.md, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          {!live ? <T k="muted">Every set is prefilled as planned. Tap an exercise to fix what went differently. Untick sets you skipped.</T> : null}

          {live && warmOpen ? (
            <Card>
              <Row style={{ justifyContent: 'space-between' }}>
                <T k="h3">Warm-up · 5 min</T>
                <Btn small kind="ghost" title="Hide" onPress={() => setWarmOpen(false)} />
              </Row>
              {GYM_WARMUP.map((w, i) => (
                <Pressable key={w} accessibilityRole="checkbox" accessibilityState={{ checked: warmDone[i] }} onPress={() => setWarmDone(warmDone.map((x, j) => (j === i ? !x : x)))} style={{ paddingVertical: 6 }}>
                  <T k="small" color={warmDone[i] ? C.dim : C.text}>
                    {warmDone[i] ? '☑' : '☐'} {w}
                  </T>
                </Pressable>
              ))}
            </Card>
          ) : null}

          {blocks.map((b) =>
            b.key === openKey || (!live && focusBlock === b.key) ? (
              <Card key={b.key} accent={live ? role.primary : role.info}>
                {b.ords.map((o, i) => exerciseSection(o, i, b.ords.length))}
                {!live || focusBlock ? <Btn small kind="ghost" title="Collapse" onPress={() => setFocusBlock(null)} /> : null}
              </Card>
            ) : (
              collapsedBlock(b)
            ),
          )}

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
            <Btn kind="danger" small title="Discard workout" onPress={discard} />
          </Card>
        </ScrollView>

        <View style={{ padding: S.md, gap: S.sm, borderTopWidth: 1, borderTopColor: C.border, backgroundColor: C.card }}>
          {showUndo ? (
            <Row style={{ justifyContent: 'space-between' }}>
              <T k="small">Set {undo!.row.set_no} of {getExercise(undo!.row.exercise_id).name} removed</T>
              <Btn small kind="secondary" title="Undo" onPress={undoRemove} />
            </Row>
          ) : null}
          {resting ? (
            <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <View style={{ flex: 1 }}>
                <T k="label" color={restLeft > 0 ? role.rest : role.success}>{restLeft > 0 ? 'Rest' : 'Go'}</T>
                <T k="display" color={restLeft > 0 ? role.rest : role.success}>{restLeft > 0 ? mmss(restLeft) : 'Go!'}</T>
                {nextUp ? (
                  <T k="small" numberOfLines={1}>
                    Next: {getExercise(nextUp.exercise_id).name} · {setText(nextUp).split(' @')[0]}
                  </T>
                ) : null}
              </View>
              <View style={{ gap: S.xs }}>
                <Btn small kind="secondary" title="+15 s" onPress={() => startRest(Math.max(0, restLeft) / 1000 + 15, nextUp)} />
                <Btn small kind="ghost" title={restLeft > 0 ? 'Skip' : 'Close'} onPress={stopRest} />
              </View>
            </Row>
          ) : null}
          {live && current && !resting ? (
            <Btn title={`Done · ${getExercise(current.exercise_id).name.split(' (')[0]} · ${setText(current).split(' @')[0]}`} onPress={() => markDone(current)} />
          ) : null}
          {!live || !current ? <Btn title="Save workout" onPress={finish} /> : null}
        </View>
      </SafeAreaView>
    </>
  );
}
