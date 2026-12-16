import { useCallback, useState } from 'react';
import { Alert, TextInput, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { getExercise } from '@/engine';
import { loadStep } from '@/engine/models/progression';
import { deleteRun, deleteSet, getSession, getSets, setSessionNote, updateSet, type SessionRow, type SetRow } from '@/data/repo';
import { useEngine } from '@/state/engine';
import { RUN_NAME, sessionTonnes } from '@/state/stats';
import { Btn, Card, ListRow, Loading, PageHeader, Screen, Sep, Sheet, Stat, Stepper, T, Title } from '@/ui/kit';
import { ExPic } from '@/ui/icons';
import { C, F } from '@/ui/theme';
import { longDate, pace, setsOf } from '@/ui/format';

/** Session detail: sets, notes, edits. Also shows a run. */
export default function SessionDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const { input, refresh } = useEngine();
  const [row, setRow] = useState<SessionRow | null>(null);
  const [sets, setSets] = useState<SetRow[]>([]);
  const [editing, setEditing] = useState(false);
  const [editSet, setEditSet] = useState<SetRow | null>(null);
  const [note, setNote] = useState('');
  const load = useCallback(async () => {
    const s = await getSession(db, id);
    setRow(s);
    setNote(s?.notes ?? '');
    if (s) setSets(await getSets(db, id));
  }, [db, id]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );
  const run = input?.runs.find((r) => r.id === id);
  if (run) {
    return (
      <Screen header={<PageHeader action="Edit" onAction={() => router.push({ pathname: '/run-log', params: { id: run.id, date: run.date } })} />}>
        <Title eyebrow={longDate(run.date)} title={RUN_NAME[run.runType]} />
        <Card>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Stat label="Distance" value={run.distanceKm} unit="km" />
            <Stat label="Time" value={Math.round(run.durationMin)} unit="min" />
            <Stat label="Pace" value={pace(run.durationMin / run.distanceKm)} unit="/km" />
          </View>
        </Card>
        <Card>
          <T k="small">{run.walkBreaks ? 'Run-walk' : 'Continuous run'}{run.rpe ? ` · effort ${run.rpe} of 10` : ''}{run.id.startsWith('hc-') ? ' · from your watch' : ''}</T>
          {run.pain && Object.keys(run.pain).length ? <T k="small" color={C.red}>Pain: {Object.entries(run.pain).map(([k, v]) => `${k} ${v}/10`).join(', ')}</T> : null}
        </Card>
        <Btn kind="danger" title="Delete run" onPress={() => Alert.alert('Delete this run?', 'This cannot be undone.', [{ text: 'Keep', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { await deleteRun(db, run.id); await refresh(); router.back(); } }])} />
      </Screen>
    );
  }
  if (!row || !input) return <Loading />;
  const log = input.sessions.find((s) => s.id === id);
  const ords = [...new Set(sets.map((s) => s.ord))].sort((a, b) => a - b);
  const effort = row.session_rpe != null ? Math.round(row.session_rpe / 2) : null;
  const ed = editSet ? (sets.find((s) => s.id === editSet.id) ?? editSet) : null;

  const patch = async (r: SetRow, p: Partial<SetRow>) => {
    setSets((xs) => xs.map((x) => (x.id === r.id ? { ...x, ...p } : x)));
    await updateSet(db, r.id, p);
  };

  return (
    <Screen
      header={<PageHeader action={editing ? 'Done' : 'Edit'} onAction={async () => { if (editing) { await setSessionNote(db, id, note); await refresh(); } setEditing(!editing); }} />}>
      <Title eyebrow={`${longDate(row.date)} · ${row.duration_min ?? '–'} min`} title={row.template_id ? `Full Body ${row.template_id}` : 'Workout'} />
      <Card>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Stat label="Sets" value={sets.length} />
          <Stat label="Lifted" value={log ? sessionTonnes(log).toFixed(1) : '–'} unit="tonnes" />
          <Stat label="Effort" value={effort ?? '–'} unit={effort != null ? 'of 5' : undefined} />
        </View>
      </Card>
      <Card pad={false}>
        {ords.map((o, i) => {
          const rs = sets.filter((s) => s.ord === o);
          const ex = getExercise(rs[0].exercise_id);
          const top = Math.max(...rs.map((r) => r.weight_kg));
          const same = rs.every((r) => r.reps === rs[0].reps && r.weight_kg === rs[0].weight_kg);
          const rir = rs.every((r) => r.rir === rs[0].rir) && rs[0].rir != null ? `${rs[0].rir} ${rs[0].rir === 1 ? 'rep' : 'reps'} left each set` : undefined;
          return (
            <View key={o}>
              {i ? <Sep /> : null}
              <ListRow pic={<ExPic pattern={ex.pattern} size={44} />} title={ex.name} sub={`${same ? setsOf(rs.length, rs[0].reps) : `${rs.length} sets: ${rs.map((r) => r.reps).join(', ')} reps`}${ex.loadType === 'bodyweight' ? '' : ` · ${top} kg`}${rir ? `\n${rir}` : ''}`} chevron={false}>
                {editing ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                    {rs.map((r) => (
                      <Btn key={r.id} small kind="secondary" title={`Set ${r.set_no}: ${r.weight_kg} × ${r.reps}`} onPress={() => setEditSet(r)} />
                    ))}
                  </View>
                ) : null}
              </ListRow>
            </View>
          );
        })}
      </Card>
      <Card title="Your note">
        {editing ? (
          <TextInput value={note} onChangeText={setNote} multiline placeholder="Add a note" placeholderTextColor={C.dim} style={{ minHeight: 80, color: C.text, fontFamily: F.body, fontSize: 15, textAlignVertical: 'top' }} />
        ) : (
          <T k="small" color={note ? C.text : C.muted}>
            {note || 'No note.'}
          </T>
        )}
      </Card>
      <Sheet visible={!!ed} onClose={() => setEditSet(null)} title={ed ? `${getExercise(ed.exercise_id).name} · set ${ed.set_no}` : ''} footer={
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Btn kind="danger" title="Remove set" onPress={async () => { if (ed) await deleteSet(db, ed.id); setEditSet(null); await load(); await refresh(); }} />
          <Btn grow title="Save set" onPress={async () => { setEditSet(null); await refresh(); }} />
        </View>
      }>
        {ed ? (
          <View style={{ alignItems: 'center', gap: 12 }}>
            <Stepper big value={ed.weight_kg} step={loadStep(getExercise(ed.exercise_id))} onChange={(v) => patch(ed, { weight_kg: v })} unit="kg" />
            <Stepper big value={ed.reps} step={1} onChange={(v) => patch(ed, { reps: Math.round(v) })} unit="reps" />
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}
