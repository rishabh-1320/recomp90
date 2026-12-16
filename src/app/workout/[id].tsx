import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Redirect, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { EXERCISES, getExercise, planSession, platesPerSide, type PlannedExercise, type PlannedSession } from '@/engine';
import { loadStep } from '@/engine/models/progression';
import {
  addExerciseToSession,
  addSet,
  completeSession,
  deleteSet,
  deleteSets,
  discardSession,
  getProfile,
  getSession,
  getSets,
  moveExercise,
  saveProfile,
  setSessionNote,
  swapExercise,
  updateSet,
  type SessionRow,
  type SetRow,
} from '@/data/repo';
import { cancelRestAlert, scheduleRestAlert } from '@/integrations/reminders';
import { useEngine } from '@/state/engine';
import { Btn, Chip, Option, PageHeader, Scale5, Sheet, Stepper, T, Tag } from '@/ui/kit';
import { ExPic, Icon } from '@/ui/icons';
import { C, F, G, S } from '@/ui/theme';
import { mmss, setsOf } from '@/ui/format';

const KEEP_AWAKE_TAG = 'workout';
const nowMs = () => Date.now();

interface Block {
  key: string;
  group?: string;
  ords: number[];
}

type SheetKind = null | 'edit' | 'menu' | 'discard' | 'plates' | 'swap' | 'pain' | 'note' | 'finish' | 'add' | 'reorder';
type SwapReason = 'busy' | 'hurts' | 'kit';
const PAIN_SITES = ['Shoulder', 'Elbow', 'Wrist', 'Lower back', 'Knee', 'Other'];

const cleanName = (n: string) => n.replace(/\s*\(.*\)/, '');
const unitFor = (exId: string) => {
  const ex = getExercise(exId);
  return ex.loadType === 'assisted' ? 'kg help' : ex.perHand ? 'kg each' : 'kg';
};

export default function WorkoutLogger() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const { input, refresh } = useEngine();
  const [session, setSession] = useState<SessionRow | null>(null);
  const [sets, setSets] = useState<SetRow[]>([]);
  const [restEnd, setRestEnd] = useState<number | null>(null);
  const [restTotal, setRestTotal] = useState(120);
  const [now, setNow] = useState(nowMs);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [sheet, setSheet] = useState<SheetKind>(null);
  const [editRow, setEditRow] = useState<SetRow | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  const [swapReason, setSwapReason] = useState<SwapReason>('busy');
  const [swapPick, setSwapPick] = useState<string | null>(null);
  const [swapAlways, setSwapAlways] = useState(false);
  const [painSite, setPainSite] = useState<string | null>(null);
  const [painLevel, setPainLevel] = useState<number | null>(null);
  const [note, setNote] = useState('');
  const [effort, setEffort] = useState<number | null>(null);
  const [discardAt, setDiscardAt] = useState<number | null>(null);
  const [addPick, setAddPick] = useState<string | null>(null);
  const alerted = useRef(false);
  const restAlertId = useRef<string | null>(null);

  const load = useCallback(async () => {
    const s = await getSession(db, id);
    setSession(s);
    setNote(s?.notes ?? '');
    setSets(await getSets(db, id));
  }, [db, id]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  useEffect(() => {
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
    return () => {
      deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
    };
  }, []);

  // Wall-clock timer: correct after the screen locks. A notification covers a locked phone.
  useEffect(() => {
    const t = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (restEnd && n >= restEnd && !alerted.current) {
        alerted.current = true;
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
    }, 500);
    return () => clearInterval(t);
  }, [restEnd]);

  useEffect(() => () => void cancelRestAlert(restAlertId.current), []);

  // Discard with a 10-second undo.
  useEffect(() => {
    if (discardAt == null) return;
    const t = setTimeout(
      async () => {
        await cancelRestAlert(restAlertId.current);
        await discardSession(db, id);
        await refresh();
        router.replace('/');
      },
      Math.max(0, discardAt - Date.now()),
    );
    return () => clearTimeout(t);
  }, [discardAt, db, id, refresh]);

  const plan = useMemo<PlannedSession | null>(() => (session?.plan ? JSON.parse(session.plan) : null), [session]);
  const peOf = useCallback((r: SetRow): PlannedExercise | undefined => plan?.exercises.find((e) => e.slotExerciseId === r.slot_exercise_id), [plan]);

  const groups = useMemo(() => {
    const m = new Map<number, SetRow[]>();
    for (const s of sets) m.set(s.ord, [...(m.get(s.ord) ?? []), s]);
    return new Map([...m.entries()].sort((a, b) => a[0] - b[0]));
  }, [sets]);

  const blocks = useMemo<Block[]>(() => {
    const out: Block[] = [];
    for (const [ord, rows] of groups) {
      const g = peOf(rows[0])?.supersetGroup;
      const last = out[out.length - 1];
      if (g && last?.group === g) last.ords.push(ord);
      else out.push({ key: `b${ord}`, group: g, ords: [ord] });
    }
    return out;
  }, [groups, peOf]);

  const queue = useMemo(() => {
    const q: SetRow[] = [];
    for (const b of blocks) {
      const rounds = Math.max(...b.ords.map((o) => groups.get(o)?.length ?? 0));
      for (let r = 0; r < rounds; r++)
        for (const o of b.ords) {
          const row = groups.get(o)?.[r];
          if (row) q.push(row);
        }
    }
    return q;
  }, [blocks, groups]);

  if (!session || !plan) return <View style={{ flex: 1, backgroundColor: C.bg }} />;
  if (session.variant === 'after') return <Redirect href={{ pathname: '/workout/after', params: { id } }} />;

  const current = queue.find((r) => !r.done) ?? null;
  const currentBlock = current ? blocks.find((b) => b.ords.includes(current.ord)) : undefined;
  const shownKey = openKey ?? currentBlock?.key ?? null;
  const exDone = [...groups.values()].filter((rows) => rows.every((r) => r.done)).length;
  const started = new Date(session.started_at).getTime();
  const elapsedMin = Math.max(1, Math.round((now - started) / 60000));
  const restLeft = restEnd ? restEnd - now : 0;
  const resting = restEnd != null && restLeft > -15000;

  const patch = async (row: SetRow, p: Partial<SetRow>) => {
    setSets((xs) => xs.map((x) => (x.id === row.id ? { ...x, ...p } : x)));
    await updateSet(db, row.id, p);
  };

  const startRest = async (sec: number, next: SetRow | null) => {
    await cancelRestAlert(restAlertId.current);
    alerted.current = false;
    setRestTotal(sec);
    setRestEnd(nowMs() + sec * 1000);
    const body = next ? `Next: ${getExercise(next.exercise_id).name}, ${next.weight_kg} kg for ${next.reps} reps` : 'Last set done. Finish and save.';
    restAlertId.current = await scheduleRestAlert(sec, body);
  };
  const stopRest = async () => {
    setRestEnd(null);
    await cancelRestAlert(restAlertId.current);
    restAlertId.current = null;
  };

  const markDone = async (row: SetRow) => {
    const pe = peOf(row);
    const done = row.done ? 0 : 1;
    await patch(row, { done, rir: row.rir ?? (done ? (pe?.targetRir ?? 2) : null) });
    if (!done) return;
    setOpenKey(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const block = blocks.find((b) => b.ords.includes(row.ord));
    const lastOfBlock = !block || block.ords[block.ords.length - 1] === row.ord;
    const i = queue.findIndex((r) => r.id === row.id);
    const next = queue.slice(i + 1).find((r) => !r.done) ?? null;
    if (lastOfBlock && next) await startRest(pe?.restSec ?? 90, next);
    else if (!next) await stopRest();
  };

  const openEdit = (r: SetRow) => {
    setEditRow(r);
    setSheet('edit');
  };

  const swapList = (ord: number) => {
    const rows = groups.get(ord) ?? [];
    const pe = rows[0] ? peOf(rows[0]) : undefined;
    const base = getExercise(pe?.slotExerciseId ?? rows[0]?.exercise_id ?? 'bb_bench');
    const ids = swapReason === 'busy' ? base.swaps.tier1 : swapReason === 'kit' ? base.swaps.tier2 : [...base.swaps.tier1, ...base.swaps.tier2].filter((x) => EXERCISES[x] && EXERCISES[x].axial !== 'high');
    const cur = rows[0]?.exercise_id;
    const out = ids.filter((x) => EXERCISES[x] && x !== cur);
    if (cur !== base.id && !out.includes(base.id)) out.unshift(base.id);
    return out.map((x) => {
      let line = '';
      if (input && plan.templateId && pe) {
        const re = planSession(input, { date: plan.date, templateId: plan.templateId, swaps: { [pe.slotExerciseId]: x } });
        const np = re.exercises.find((e) => e.slotExerciseId === pe.slotExerciseId);
        const ex = getExercise(x);
        line = np ? `${setsOf(np.sets, np.targetReps)}${ex.loadType === 'bodyweight' ? '' : ` · ${np.loadKg} ${unitFor(x)}`}` : '';
        return { id: x, line, load: np?.loadKg ?? ex.startLoad, reps: np?.targetReps ?? pe.targetReps };
      }
      return { id: x, line, load: getExercise(x).startLoad, reps: pe?.targetReps ?? 8 };
    });
  };

  const doSwap = async (ord: number, newId: string, always: boolean) => {
    const opt = swapList(ord).find((o) => o.id === newId);
    await swapExercise(db, id, ord, newId, opt?.load ?? getExercise(newId).startLoad, opt?.reps ?? 8, true);
    const rows = groups.get(ord) ?? [];
    const pe = rows[0] ? peOf(rows[0]) : undefined;
    if (always && pe) {
      const p = await getProfile(db);
      await saveProfile(db, { ...p, exerciseSwaps: { ...(p.exerciseSwaps ?? {}), [pe.slotExerciseId]: { exerciseId: newId } } });
    }
    setSheet(null);
    setSwapPick(null);
    await load();
  };

  const toShort = async () => {
    if (!input || !plan.templateId) return;
    const ex = planSession(input, { date: plan.date, templateId: plan.templateId, mode: 'express' });
    const keep = new Map(ex.exercises.map((e) => [e.slotExerciseId, e.sets]));
    const drop: number[] = [];
    for (const rows of groups.values()) {
      const n = keep.get(rows[0].slot_exercise_id);
      rows.forEach((r, i) => {
        if (!r.done && (n == null || i >= n)) drop.push(r.id);
      });
    }
    await deleteSets(db, drop);
    setSheet(null);
    await load();
  };

  const finish = async () => {
    if (!sets.some((s) => s.done)) return;
    await stopRest();
    await completeSession(db, id, { sessionRpe: (effort ?? 3) * 2, durationMin: elapsedMin, notes: note.trim() || undefined });
    await refresh();
    router.replace({ pathname: '/workout/summary', params: { id } });
  };

  // ---------- pieces ----------

  const setRow = (r: SetRow, isCur: boolean) => {
    const ex = getExercise(r.exercise_id);
    const bw = ex.loadType === 'bodyweight';
    return (
      <Pressable
        key={r.id}
        accessibilityRole="button"
        accessibilityHint="Edit this set"
        onPress={() => openEdit(r)}
        style={[
          { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, borderRadius: 16, paddingHorizontal: 12 },
          isCur && { backgroundColor: 'rgba(94,234,212,0.08)', borderWidth: 1, borderColor: 'rgba(94,234,212,0.35)' },
        ]}>
        <Text style={{ width: 48, color: C.muted, fontSize: 13, fontFamily: F.medium }}>Set {r.set_no}</Text>
        <Text style={{ flex: 1, color: r.done || isCur ? C.text : C.muted, fontFamily: F.head, fontSize: 18, fontVariant: ['tabular-nums'] }}>
          {bw ? (r.weight_kg ? `+${r.weight_kg}` : 'BW') : r.weight_kg}
          <Text style={{ fontFamily: F.body, fontSize: 13, color: C.muted }}>{bw && !r.weight_kg ? '' : ` ${unitFor(r.exercise_id)}`}</Text>
        </Text>
        <Text style={{ flex: 1, color: r.done || isCur ? C.text : C.muted, fontFamily: F.head, fontSize: 18 }}>
          {r.reps}
          <Text style={{ fontFamily: F.body, fontSize: 13, color: C.muted }}> reps</Text>
        </Text>
        {r.pain_flag ? <Icon name="pain" size={16} color={C.red} /> : null}
        {r.done ? (
          <Pressable accessibilityLabel="Undo done" onPress={() => markDone(r)} hitSlop={8} style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="check" size={18} color={C.bg} stroke={2.6} />
          </Pressable>
        ) : isCur ? (
          <Pressable accessibilityRole="button" onPress={() => markDone(r)} style={{ height: 40, paddingHorizontal: 18, borderRadius: 20, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: C.primaryText, fontFamily: F.semi, fontSize: 14 }}>Done</Text>
          </Pressable>
        ) : (
          <View style={{ width: 32, height: 32, borderRadius: 16, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.2)' }} />
        )}
      </Pressable>
    );
  };

  const openExercise = (ord: number, idx: number, size: number) => {
    const rows = groups.get(ord) ?? [];
    if (!rows.length) return null;
    const pe = peOf(rows[0]);
    const ex = getExercise(rows[0].exercise_id);
    const swapped = pe && rows[0].exercise_id !== pe.exerciseId;
    const last = !swapped ? pe?.last : undefined;
    const top = rows[0].weight_kg;
    return (
      <View key={ord} style={{ gap: 10 }}>
        {size > 1 ? <Text style={{ color: C.tealLight, fontSize: 12, fontFamily: F.semi, letterSpacing: 0.7, textTransform: 'uppercase' }}>{`Pair ${String.fromCharCode(65 + blocks.filter((b) => b.group).findIndex((b) => b.ords.includes(ord)))} · ${idx + 1} of ${size}`}</Text> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <ExPic pattern={ex.pattern} size={48} />
          <Text style={{ flex: 1, color: C.text, fontFamily: F.head, fontSize: 22, letterSpacing: -0.6 }}>{cleanName(ex.name)}</Text>
          <Pressable hitSlop={10} onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: ex.id } })}>
            <Text style={{ color: C.accent, fontFamily: F.medium, fontSize: 13 }}>How to</Text>
          </Pressable>
        </View>
        {pe ? (
          <T k="small" color={C.soft}>
            Goal: {setsOf(rows.length, pe.targetReps, ex.perSide)}
            {ex.loadType === 'bodyweight' ? '' : ` at ${top} ${unitFor(ex.id)}`}. Stop with {pe.targetRir} {pe.targetRir === 1 ? 'rep' : 'reps'} left in the tank.
          </T>
        ) : null}
        {last?.length ? (
          <T k="muted">
            Last time: {last.map((l) => `${ex.loadType === 'bodyweight' ? '' : `${l.weightKg} kg × `}${l.reps}`).join(', ')}
          </T>
        ) : null}
        <View style={{ gap: 4 }}>{rows.map((r) => setRow(r, current?.id === r.id))}</View>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Btn small kind="secondary" icon="plus" title="Add set" onPress={() => addSet(db, id, rows[rows.length - 1], false).then(load)} />
          <Btn small kind="secondary" icon="swap" title="Swap" onPress={() => { setTarget(ord); setSwapReason('busy'); setSwapPick(null); setSwapAlways(false); setSheet('swap'); }} />
          <Btn small kind="secondary" icon="pain" title="Pain" onPress={() => { setTarget(ord); setPainSite(null); setPainLevel(null); setSheet('pain'); }} />
          <Btn small kind="secondary" icon="note" title="Note" onPress={() => setSheet('note')} />
          {ex.loadType === 'barbell' ? <Btn small kind="secondary" icon="plate" title="Plates" onPress={() => { setTarget(ord); setSheet('plates'); }} /> : null}
        </View>
      </View>
    );
  };

  const folded = (b: Block) => {
    const rows = b.ords.flatMap((o) => groups.get(o) ?? []);
    const done = rows.filter((r) => r.done);
    const all = done.length === rows.length && rows.length > 0;
    return (
      <Pressable key={b.key} accessibilityRole="button" onPress={() => setOpenKey(b.key)} style={({ pressed }) => [cardStyle, { paddingVertical: 14, opacity: pressed ? 0.75 : 1 }]}>
        {b.ords.map((o) => {
          const rs = groups.get(o) ?? [];
          const ex = getExercise(rs[0].exercise_id);
          const d = rs.filter((r) => r.done);
          const top = Math.max(0, ...d.map((r) => r.weight_kg));
          const bestReps = Math.max(0, ...d.filter((r) => r.weight_kg === top).map((r) => r.reps));
          const pe = peOf(rs[0]);
          return (
            <View key={o} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <ExPic pattern={ex.pattern} size={40} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: all ? C.soft : C.text, fontFamily: F.semi, fontSize: 15 }}>{cleanName(ex.name)}</Text>
                <Text style={{ color: C.muted, fontSize: 13, fontFamily: F.body }}>
                  {d.length
                    ? `${d.length} ${d.length === 1 ? 'set' : 'sets'} done${ex.loadType === 'bodyweight' ? '' : ` · ${top} kg`} · best set ${bestReps} reps`
                    : pe
                      ? `Next · ${setsOf(rs.length, pe.targetReps)}${ex.loadType === 'bodyweight' ? '' : ` · ${rs[0].weight_kg} kg`}`
                      : `${rs.length} sets`}
                </Text>
              </View>
              {all ? (
                <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="check" size={15} color={C.bg} stroke={2.6} />
                </View>
              ) : (
                <Icon name="chevron" size={16} color={C.muted} />
              )}
            </View>
          );
        })}
      </Pressable>
    );
  };

  // ---------- sheets ----------
  const editEx = editRow ? getExercise(editRow.exercise_id) : null;
  const editLive = editRow ? (sets.find((s) => s.id === editRow.id) ?? editRow) : null;
  const tRows = target != null ? (groups.get(target) ?? []) : [];
  const tEx = tRows[0] ? getExercise(tRows[0].exercise_id) : null;
  const plateKg = tRows.find((r) => !r.done)?.weight_kg ?? tRows[0]?.weight_kg ?? 20;
  const plates = platesPerSide(plateKg);
  const swapOpts = target != null && sheet === 'swap' ? swapList(target) : [];

  const header = (
    <PageHeader over={`${plan.name} · ${elapsedMin} min`} title={`${exDone} of ${groups.size} exercises`} action="•••" onAction={() => setSheet('menu')} onBack={() => router.back()} />
  );

  if (discardAt != null) {
    const left = Math.max(0, Math.ceil((discardAt - now) / 1000));
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, experimental_backgroundImage: G.screen, paddingTop: insets.top, justifyContent: 'center', padding: 24, gap: 16 } as object}>
        <Text style={{ color: C.text, fontFamily: F.head, fontSize: 28 }}>Workout discarded</Text>
        <T k="muted">Nothing from this session will be saved. Undo within {left} seconds.</T>
        <Btn title={`Undo · ${left}`} onPress={() => setDiscardAt(null)} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, experimental_backgroundImage: G.screen, paddingTop: insets.top } as object}>
      {header}
      <ScrollView contentContainerStyle={{ paddingHorizontal: S.lg, gap: 12, paddingBottom: 160 + insets.bottom }}>
        {blocks.map((b) =>
          b.key === shownKey ? (
            <View key={b.key} style={[cardStyle, { gap: 22, borderColor: 'rgba(255,255,255,0.14)' }]}>
              {b.ords.map((o, i) => openExercise(o, i, b.ords.length))}
            </View>
          ) : (
            folded(b)
          ),
        )}
        {!current ? (
          <View style={[cardStyle, { gap: 10 }]}>
            <Text style={{ color: C.text, fontFamily: F.head, fontSize: 20 }}>All sets done</Text>
            <T k="muted">Finish to save and see your summary.</T>
          </View>
        ) : null}
      </ScrollView>

      {/* Pinned bottom: rest timer, or finish. */}
      <View style={{ position: 'absolute', left: 12, right: 12, bottom: insets.bottom + 12 }}>
        {resting ? (
          <View style={{ borderRadius: 30, padding: 16, gap: 10, backgroundColor: 'rgba(16,22,26,0.96)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', boxShadow: '0 12px 40px rgba(0,0,0,0.5)' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View>
                <Text style={{ color: C.muted, fontSize: 12, fontFamily: F.semi }}>{restLeft > 0 ? `Rest${current ? ` · next set ${current.set_no}` : ''}` : 'Go'}</Text>
                <Text style={{ color: restLeft > 0 ? C.text : C.accent, fontFamily: F.head, fontSize: 32, fontVariant: ['tabular-nums'] }}>
                  {restLeft > 0 ? mmss(restLeft) : 'Go!'}
                  <Text style={{ fontFamily: F.body, fontSize: 14, color: C.muted }}> of {mmss(restTotal * 1000)}</Text>
                </Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Btn small kind="secondary" title="+30 s" onPress={() => startRest(Math.max(0, restLeft) / 1000 + 30, current)} />
                <Btn small title={restLeft > 0 ? 'Skip rest' : 'Close'} onPress={stopRest} />
              </View>
            </View>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: C.track }}>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: C.accent, width: `${Math.round(Math.max(0, Math.min(1, 1 - restLeft / (restTotal * 1000))) * 100)}%` }} />
            </View>
          </View>
        ) : !current ? (
          <Btn title="Finish workout" onPress={() => setSheet('finish')} />
        ) : null}
      </View>

      {/* Edit a set */}
      <Sheet visible={sheet === 'edit' && !!editLive} onClose={() => setSheet(null)} title={editEx ? `${cleanName(editEx.name)} · set ${editLive?.set_no}` : ''}
        footer={
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn kind="danger" title="Remove set" onPress={async () => { if (editLive) await deleteSet(db, editLive.id); setSheet(null); await load(); }} />
            <Btn grow title={editLive?.done ? 'Save set' : 'Save and mark done'} onPress={async () => { if (editLive && !editLive.done) await markDone(editLive); setSheet(null); }} />
          </View>
        }>
        {editLive && editEx ? (
          <>
            {editEx.loadType !== 'bodyweight' ? (
              <View style={{ gap: 6, alignItems: 'center' }}>
                <T k="label">Weight</T>
                <Stepper big value={editLive.weight_kg} step={loadStep(editEx)} onChange={(v) => patch(editLive, { weight_kg: v })} unit={unitFor(editEx.id)} />
              </View>
            ) : null}
            <View style={{ gap: 6, alignItems: 'center' }}>
              <T k="label">Reps</T>
              <Stepper big value={editLive.reps} step={1} onChange={(v) => patch(editLive, { reps: Math.round(v) })} unit="reps" />
            </View>
            <T k="small" style={{ fontFamily: F.semi }}>How many more reps could you do?</T>
            <Scale5 value={editLive.rir} onChange={(v) => patch(editLive, { rir: v })} labels={['0', '1', '2', '3', '4+']} low="0 = failure" high="2 = good" />
          </>
        ) : null}
      </Sheet>

      {/* Workout menu */}
      <Sheet visible={sheet === 'menu'} onClose={() => setSheet(null)} title="Workout options">
        <Option icon="list" title="Reorder exercises" sub="Move an exercise up or down" onPress={() => setSheet('reorder')} />
        <Option icon="plus" title="Add an exercise" sub="From the library" onPress={() => { setAddPick(null); setSheet('add'); }} />
        {plan.mode !== 'express' ? <Option icon="clock" title="Switch to 35-min version" sub="Keeps main lifts only" onPress={toShort} /> : null}
        <Option icon="check" title="Finish workout" sub="Save and see summary" onPress={() => setSheet(sets.some((s) => s.done) ? 'finish' : 'discard')} />
        <Pressable onPress={() => setSheet('discard')} style={{ padding: 14 }}>
          <Text style={{ color: C.red, fontFamily: F.semi, fontSize: 15 }}>Discard workout</Text>
        </Pressable>
      </Sheet>

      {/* Reorder */}
      <Sheet visible={sheet === 'reorder'} onClose={() => setSheet(null)} title="Reorder exercises" footer={<Btn title="Done" onPress={() => setSheet(null)} />}>
        {[...groups.entries()].map(([ord, rows], i, arr) => (
          <View key={ord} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <ExPic pattern={getExercise(rows[0].exercise_id).pattern} size={36} />
            <T k="small" style={{ flex: 1 }}>{cleanName(getExercise(rows[0].exercise_id).name)}</T>
            <Btn small kind="secondary" title="Up" disabled={i === 0} onPress={async () => { await moveExercise(db, id, ord, arr[i - 1][0]); await load(); }} />
            <Btn small kind="secondary" title="Down" disabled={i === arr.length - 1} onPress={async () => { await moveExercise(db, id, ord, arr[i + 1][0]); await load(); }} />
          </View>
        ))}
      </Sheet>

      {/* Add exercise */}
      <Sheet visible={sheet === 'add'} onClose={() => setSheet(null)} title="Add an exercise" footer={<Btn title="Add" disabled={!addPick} onPress={async () => { const ex = getExercise(addPick!); await addExerciseToSession(db, id, ex.id, 3, ex.kind === 'compound' ? 8 : 12, ex.startLoad); setSheet(null); await load(); }} />}>
        {Object.values(EXERCISES).map((ex) => (
          <Option key={ex.id} title={ex.name} sub={ex.kind === 'compound' ? '3 sets of 8 reps' : '3 sets of 12 reps'} selected={addPick === ex.id} onPress={() => setAddPick(ex.id)} />
        ))}
      </Sheet>

      {/* Discard */}
      <Sheet visible={sheet === 'discard'} onClose={() => setSheet(null)} title="Discard this workout?" sub="Nothing from this session will be saved. Use this if you started by mistake. You can undo for 10 seconds."
        footer={
          <>
            <Btn kind="danger" title="Discard workout" onPress={async () => { setSheet(null); await stopRest(); setDiscardAt(nowMs() + 10000); }} />
            <Btn kind="secondary" title="Keep logging" onPress={() => setSheet(null)} />
          </>
        }>
        <T k="muted">
          {plan.name} · {elapsedMin} min · {exDone} of {groups.size} exercises
        </T>
      </Sheet>

      {/* Plate calculator */}
      <Sheet visible={sheet === 'plates'} onClose={() => setSheet(null)} title="Load the bar" footer={<Btn title="Close" onPress={() => setSheet(null)} />}>
        <Text style={{ color: C.text, fontFamily: F.head, fontSize: 44, textAlign: 'center' }}>
          {plateKg}
          <Text style={{ fontFamily: F.body, fontSize: 18, color: C.muted }}> kg</Text>
        </Text>
        <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 4, height: 90 }}>
          <View style={{ width: 60, height: 8, backgroundColor: C.soft, borderRadius: 3 }} />
          {plates.plates.map((p, i) => (
            <View key={i} style={{ width: 14, height: 30 + Math.min(55, p * 2.6), borderRadius: 4, backgroundColor: p >= 20 ? C.blue : p >= 10 ? C.violet : p >= 5 ? C.accent : C.yellow }} />
          ))}
        </View>
        <T k="label">On each side</T>
        <T k="body">{plates.plates.length ? plates.plates.map((p) => `${p} kg`).join(' + ') : 'Empty bar'}</T>
        {plates.remainderKg ? <T k="muted">{plates.remainderKg} kg can’t be made with standard plates.</T> : null}
        <T k="muted">Bar · Standard 20 kg{tEx ? ` · ${cleanName(tEx.name)}` : ''}</T>
      </Sheet>

      {/* Swap exercise */}
      <Sheet visible={sheet === 'swap'} onClose={() => setSheet(null)} title={tEx ? `Swap ${cleanName(tEx.name).toLowerCase()}` : 'Swap'}
        footer={<Btn title="Swap" disabled={!swapPick} onPress={() => target != null && swapPick && doSwap(target, swapPick, swapAlways)} />}>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          <Chip label="Machine busy" selected={swapReason === 'busy'} onPress={() => { setSwapReason('busy'); setSwapPick(null); }} />
          <Chip label="It hurts" selected={swapReason === 'hurts'} onPress={() => { setSwapReason('hurts'); setSwapPick(null); }} />
          <Chip label="No equipment" selected={swapReason === 'kit'} onPress={() => { setSwapReason('kit'); setSwapPick(null); }} />
        </View>
        {swapOpts.length ? (
          swapOpts.map((o, i) => (
            <Option key={o.id} title={getExercise(o.id).name} sub={`${o.line}\n${i === 0 ? 'Same muscles · closest match' : getExercise(o.id).loadType === 'bodyweight' ? 'No equipment' : 'Same muscles'}`} selected={swapPick === o.id} onPress={() => setSwapPick(o.id)} />
          ))
        ) : (
          <T k="muted">No other options for this reason.</T>
        )}
        <Option title="Use from now on" sub={`In every ${plan.name}`} selected={swapAlways} onPress={() => setSwapAlways(!swapAlways)} />
      </Sheet>

      {/* Pain check */}
      <Sheet visible={sheet === 'pain'} onClose={() => setSheet(null)} title="Where does it hurt?"
        footer={
          painLevel != null && painLevel >= 3 ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Btn kind="danger" title="End workout" onPress={() => { setSheet(null); setTimeout(() => setSheet(sets.some((s) => s.done) ? 'finish' : 'discard'), 350); }} />
              <Btn grow title="Use safer exercise" onPress={async () => {
                const rows = tRows;
                const flag = [...rows].reverse().find((r) => r.done) ?? rows[0];
                if (flag) await patch(flag, { pain_flag: 1 });
                setSwapReason('hurts');
                setSwapPick(null);
                setSheet('swap');
              }} />
            </View>
          ) : (
            <Btn title="Soreness: keep going" disabled={painLevel == null} onPress={() => setSheet(null)} />
          )
        }>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {PAIN_SITES.map((p) => (
            <Chip key={p} label={p} selected={painSite === p} color={C.red} onPress={() => setPainSite(p)} />
          ))}
        </View>
        <T k="small" style={{ fontFamily: F.semi }}>How bad is it?</T>
        <Scale5 value={painLevel} onChange={setPainLevel} low="Mild twinge" high="Sharp, must stop" />
        {painLevel != null ? (
          painLevel >= 3 ? (
            <View style={{ borderRadius: 18, padding: 14, backgroundColor: 'rgba(253,164,175,0.10)', borderWidth: 1, borderColor: 'rgba(253,164,175,0.3)' }}>
              <T k="small">
                Stop {tEx ? cleanName(tEx.name).toLowerCase() : 'this exercise'} today. Try a safer swap instead. If pain lasts 48 hours, see a physio.
              </T>
            </View>
          ) : (
            <T k="small" color={C.soft}>A dull, even ache that eases as you warm up is normal soreness. Safe to keep going.</T>
          )
        ) : null}
      </Sheet>

      {/* Note */}
      <Sheet visible={sheet === 'note'} onClose={() => setSheet(null)} title="Note" footer={<Btn title="Save note" onPress={async () => { await setSessionNote(db, id, note); setSheet(null); }} />}>
        <TextInput value={note} onChangeText={setNote} multiline placeholder="Knee felt fine. Gym was busy…" placeholderTextColor={C.dim} style={{ minHeight: 110, color: C.text, fontFamily: F.body, fontSize: 15, borderRadius: 18, borderWidth: 1, borderColor: C.pillBorder, padding: 14, textAlignVertical: 'top' }} />
      </Sheet>

      {/* Finish */}
      <Sheet visible={sheet === 'finish'} onClose={() => setSheet(null)} title="Finish workout" sub={`${sets.filter((s) => s.done).length} sets done in ${elapsedMin} min.`} footer={<Btn title="Save workout" disabled={effort == null} onPress={finish} />}>
        <T k="small" style={{ fontFamily: F.semi }}>How hard was it overall?</T>
        <Scale5 value={effort} onChange={setEffort} low="Easy" high="Max effort" />
        {sets.some((s) => !s.done) ? <Tag text={`${sets.filter((s) => !s.done).length} sets not done will be dropped`} color={C.yellow} /> : null}
      </Sheet>
    </View>
  );
}

const cardStyle = { borderRadius: 28, paddingHorizontal: 18, paddingVertical: 18, gap: 12, borderWidth: 1, borderColor: C.glassBorder, backgroundColor: 'rgba(255,255,255,0.04)', experimental_backgroundImage: G.card } as const;
