import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { getExercise, type PlannedDay, type PlannedSession } from '@/engine';
import { loadStep } from '@/engine/models/progression';
import { addSet, completeSession, deleteSet, getSession, getSets, setOverrides, updateSet } from '@/data/repo';
import { useEngine } from '@/state/engine';
import { begin, sessionFor } from '@/state/session';
import { Btn, Card, Chip, ListRow, Loading, PageHeader, Q, Scale5, Screen, Sep, Sheet, Stepper, T, Tag, Title } from '@/ui/kit';
import { ExPic } from '@/ui/icons';
import { C } from '@/ui/theme';
import { setsOf } from '@/ui/format';

interface Line {
  slot: string;
  exerciseId: string;
  sets: number;
  reps: number;
  weight: number;
  plan: { sets: number; reps: number; weight: number };
}
type How = 'plan' | 'changes' | 'skipped';

const lineText = (l: { sets: number; reps: number; weight: number }, exId: string) => `${setsOf(l.sets, l.reps)}${getExercise(exId).loadType === 'bodyweight' ? '' : ` · ${l.weight} kg`}`;

/** Quick log after: same as plan, edit only what changed. */
export default function LogAfter() {
  const p = useLocalSearchParams<{ date?: string; id?: string }>();
  const db = useSQLiteContext();
  const { input, output, refresh } = useEngine();
  const [plan, setPlan] = useState<PlannedSession | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [how, setHow] = useState<How>('plan');
  const [effort, setEffort] = useState<number | null>(null);
  const [edit, setEdit] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      if (p.id) {
        const s = await getSession(db, p.id);
        if (!s?.plan) return;
        const pl = JSON.parse(s.plan) as PlannedSession;
        setPlan(pl);
        const rows = await getSets(db, p.id);
        setLines(
          pl.exercises.map((e) => {
            const rs = rows.filter((r) => r.slot_exercise_id === e.slotExerciseId);
            const base = { sets: e.sets, reps: e.targetReps, weight: e.loadKg ?? 0 };
            return { slot: e.slotExerciseId, exerciseId: rs[0]?.exercise_id ?? e.exerciseId, sets: rs.length || e.sets, reps: rs[0]?.reps ?? e.targetReps, weight: rs[0]?.weight_kg ?? base.weight, plan: base };
          }),
        );
      } else if (input && output) {
        const date = p.date ?? output.today;
        const day = output.week.find((d) => d.date === date) as PlannedDay | undefined;
        if (!day || day.slot.kind !== 'gym') return;
        const pl = sessionFor(input, date, day.slot.templateId, 'full');
        setPlan(pl);
        setLines(pl.exercises.map((e) => ({ slot: e.slotExerciseId, exerciseId: e.exerciseId, sets: e.sets, reps: e.targetReps, weight: e.loadKg ?? 0, plan: { sets: e.sets, reps: e.targetReps, weight: e.loadKg ?? 0 } })));
      }
    })();
    // Build once from the plan; edits stay local until Save.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, p.id, p.date, !!input]);

  if (!plan) return <Loading />;
  const changed = (l: Line) => l.sets !== l.plan.sets || l.reps !== l.plan.reps || l.weight !== l.plan.weight;
  const diff = (l: Line) => {
    const out: string[] = [];
    if (l.reps !== l.plan.reps) out.push(`${l.reps} reps, not ${l.plan.reps}`);
    if (l.weight !== l.plan.weight) out.push(`${l.weight} kg, not ${l.plan.weight}`);
    if (l.sets !== l.plan.sets) out.push(`${l.sets} sets, not ${l.plan.sets}`);
    return `Changed: ${out.join(', ')}`;
  };
  const cur = edit != null ? lines[edit] : null;
  const set = (i: number, patch: Partial<Line>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  const save = async () => {
    setBusy(true);
    try {
      if (how === 'skipped') {
        await setOverrides(db, { [plan.date]: { slot: { kind: 'gym', templateId: plan.templateId }, reason: 'skipped' } });
        await refresh();
        router.replace('/');
        return;
      }
      const id = p.id ?? (await begin(db, plan, 'after'));
      const rows = await getSets(db, id);
      for (const l of lines) {
        const rs = rows.filter((r) => r.slot_exercise_id === l.slot);
        for (let i = 0; i < rs.length; i++) {
          if (i >= l.sets) await deleteSet(db, rs[i].id);
          else await updateSet(db, rs[i].id, { weight_kg: l.weight, reps: l.reps, done: 1 });
        }
        for (let i = rs.length; i < l.sets && rs.length; i++) await addSet(db, id, { ...rs[0], weight_kg: l.weight, reps: l.reps }, true);
      }
      await completeSession(db, id, { sessionRpe: (effort ?? 3) * 2, durationMin: plan.estimatedMinutes });
      await refresh();
      router.replace({ pathname: '/workout/summary', params: { id } });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen header={<PageHeader over="Logged later" />} footer={<Btn title={how === 'skipped' ? 'Mark skipped' : 'Save workout'} disabled={busy || (how !== 'skipped' && effort == null)} onPress={save} />}>
      <Title eyebrow="You didn’t log live. That’s fine." title={`How did ${plan.name} go?`} />
      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
        <Chip label="All as planned" selected={how === 'plan'} onPress={() => { setHow('plan'); setLines(lines.map((l) => ({ ...l, ...l.plan }))); }} />
        <Chip label="Some changes" selected={how === 'changes'} onPress={() => setHow('changes')} />
        <Chip label="Skipped" selected={how === 'skipped'} color={C.red} onPress={() => setHow('skipped')} />
      </View>
      {how !== 'skipped' ? (
        <>
          <Card pad={false}>
            {lines.map((l, i) => {
              const ex = getExercise(l.exerciseId);
              const c = changed(l);
              return (
                <View key={l.slot}>
                  {i ? <Sep /> : null}
                  <ListRow pic={<ExPic pattern={ex.pattern} size={44} />} title={ex.name} sub={c ? `${lineText(l, l.exerciseId)}\n${diff(l)}` : lineText(l, l.exerciseId)} right={c ? undefined : 'As planned'} rightColor={C.accent} onPress={() => { setHow('changes'); setEdit(i); }}>
                    {c ? <View style={{ alignSelf: 'flex-start', marginTop: 4 }}><Tag text="Edited" color={C.yellow} /></View> : null}
                  </ListRow>
                </View>
              );
            })}
          </Card>
          <T k="muted">Tap an exercise to edit what changed.</T>
          <Card>
            <Q>How hard was it overall?</Q>
            <Scale5 value={effort} onChange={setEffort} low="Easy" high="Max effort" />
          </Card>
        </>
      ) : (
        <Card>
          <T k="small">Marked skipped. The rest of the week stays the same, and next week builds from what you did.</T>
        </Card>
      )}
      <Sheet visible={!!cur} onClose={() => setEdit(null)} title={cur ? getExercise(cur.exerciseId).name : ''} sub={cur ? `Planned: ${lineText(cur.plan, cur.exerciseId)}` : ''} footer={<Btn title="Save" onPress={() => setEdit(null)} />}>
        {cur && edit != null ? (
          <View style={{ gap: 14, alignItems: 'center' }}>
            <T k="label">Sets</T>
            <Stepper value={cur.sets} step={1} min={0} onChange={(v) => set(edit, { sets: Math.round(v) })} unit="sets" />
            <T k="label">Reps per set</T>
            <Stepper value={cur.reps} step={1} min={0} onChange={(v) => set(edit, { reps: Math.round(v) })} unit="reps" />
            {getExercise(cur.exerciseId).loadType !== 'bodyweight' ? (
              <>
                <T k="label">Weight</T>
                <Stepper value={cur.weight} step={loadStep(getExercise(cur.exerciseId))} onChange={(v) => set(edit, { weight: v })} unit="kg" />
              </>
            ) : null}
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}
