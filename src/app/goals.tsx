import { useCallback, useState } from 'react';
import { TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { addDays, adjustGoal, evaluateGoal, personalGoal, type Goal } from '@/engine';
import { getGoalCycle, recentDecisions, saveGoalCycle, type GoalCycleRecord } from '@/data/repo';
import { useEngine } from '@/state/engine';
import { Btn, Card, Chip, Loading, Meter, PageHeader, Row, Screen, T, Title } from '@/ui/kit';
import { dayMonth } from '@/ui/format';
import { C, S } from '@/ui/theme';

export default function GoalsScreen() {
  const db = useSQLiteContext();
  const { input, output, refresh } = useEngine();
  const [record, setRecord] = useState<GoalCycleRecord | null>(null);
  const [draft, setDraft] = useState<Goal[] | null>(null);
  const [personal, setPersonal] = useState('');
  const [prev, setPrev] = useState<GoalCycleRecord | null>(null);
  const [changes, setChanges] = useState<string[]>([]);

  const cyc = output?.goalCycle;

  const load = useCallback(async () => {
    if (!cyc || !output) return;
    const r = await getGoalCycle(db, cyc.index);
    setRecord(r);
    setDraft(r ? null : cyc.proposed);
    const p = cyc.index > 0 ? await getGoalCycle(db, cyc.index - 1) : null;
    setPrev(p);
    if (p) {
      const end = addDays(p.start, 13);
      const ds = await recentDecisions(db, 200);
      setChanges(ds.filter((d) => d.date >= p.start && d.date <= end && /progress|deload|kcal|swap|tune|volume/i.test(d.rule_id)).slice(0, 6).map((d) => d.explanation));
    }
  }, [db, cyc, output]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!input || !output || !cyc) return <Loading />;

  const accept = async () => {
    const goals = [...(draft ?? []), ...(personal.trim() ? [personalGoal(personal.trim())] : [])];
    const rec: GoalCycleRecord = { idx: cyc.index, start: cyc.start, goals, done: [], acceptedAt: new Date().toISOString() };
    await saveGoalCycle(db, rec);
    setRecord(rec);
    setDraft(null);
    setPersonal('');
    await refresh();
  };

  const toggleDone = async (id: string) => {
    if (!record) return;
    const done = record.done.includes(id) ? record.done.filter((x) => x !== id) : [...record.done, id];
    const rec = { ...record, done };
    await saveGoalCycle(db, rec);
    setRecord(rec);
  };

  const prevEval = prev
    ? prev.goals.map((g) => ({ g, p: evaluateGoal(g, input, prev.start, addDays(prev.start, 13), prev.done.includes(g.id)) }))
    : [];
  const showReview = prev && !prev.reviewedAt;
  const wins = output.lifts.filter((l) => l.status === 'progressing').map((l) => l.name);

  return (
    <Screen header={<PageHeader over={`Cycle ${cyc.index + 1}`} />}>
      <Title eyebrow={`${dayMonth(cyc.start)} – ${dayMonth(cyc.end)}`} title="2-week goals" sub="Sized to be about 70% likely. Missed goals are information, not failure." />

      {showReview ? (
        <Card accent={C.blue} title="Last 2 weeks">
          {prevEval.map(({ g, p }) => (
            <T key={g.id} color={p.hit ? C.accent : p.paused ? C.yellow : C.muted}>
              {p.hit ? 'Hit' : p.paused ? 'Paused' : 'Missed'}: {g.title} ({p.label})
            </T>
          ))}
          {wins.length ? <T>Wins: {wins.slice(0, 4).join(', ')} still climbing.</T> : null}
          {changes.length ? (
            <>
              <T k="label">What the coach changed</T>
              {changes.map((c, i) => (
                <T key={i} k="muted">• {c}</T>
              ))}
            </>
          ) : null}
          <T k="muted">Missed goals are information, not failure. New goals adjust to what happened.</T>
          <Btn small title="Got it" onPress={async () => {
            await saveGoalCycle(db, { ...prev!, reviewedAt: new Date().toISOString() });
            setPrev({ ...prev!, reviewedAt: new Date().toISOString() });
          }} />
        </Card>
      ) : null}

      {draft ? (
        <Card title="Proposed goals">
          <T k="muted">Make each one easier or harder, drop it, or add your own.</T>
          {draft.map((g, i) => (
            <View key={g.id} style={{ gap: S.xs }}>
              <T>
                {g.kind === 'performance' ? 'Performance' : g.kind === 'habit' ? 'Habit' : 'Body'}: {g.title}
              </T>
              <Row>
                <Btn small kind="secondary" title="Easier" onPress={() => setDraft(draft.map((x, j) => (j === i ? adjustGoal(x, -1) : x)))} />
                <Btn small kind="secondary" title="Harder" onPress={() => setDraft(draft.map((x, j) => (j === i ? adjustGoal(x, 1) : x)))} />
                <Btn small kind="ghost" title="Drop" onPress={() => setDraft(draft.filter((_, j) => j !== i))} />
              </Row>
            </View>
          ))}
          <T k="label">Personal goal (optional)</T>
          <TextInput
            value={personal}
            onChangeText={setPersonal}
            placeholder="e.g. Cook dinner at home 5 nights"
            placeholderTextColor={C.dim}
            style={{ color: C.text, borderWidth: 1, borderColor: C.controlBorder, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, fontSize: 15 }}
          />
          <Btn title="Accept goals" onPress={accept} />
        </Card>
      ) : null}

      {record ? (
        <Card title="This cycle">
          {record.goals.map((g) => {
            const p = evaluateGoal(g, input, cyc.start, cyc.end, record.done.includes(g.id));
            return (
              <View key={g.id} style={{ gap: S.xs }}>
                <Meter label={g.title} value={Math.round(p.progress * 100)} target={100} unit="%" color={p.hit ? C.accent : p.paused ? C.yellow : C.blue} note={p.paused ? 'Paused' : p.label} fmt={(v) => String(v)} />
                {g.kind === 'personal' ? <Chip label={record.done.includes(g.id) ? 'Done' : 'Mark done'} selected={record.done.includes(g.id)} onPress={() => toggleDone(g.id)} /> : null}
              </View>
            );
          })}
          <Btn small kind="ghost" title="Re-pick goals" onPress={() => {
            setDraft(record.goals.filter((g) => g.kind !== 'personal'));
            setPersonal(record.goals.find((g) => g.kind === 'personal')?.title ?? '');
            setRecord(null);
          }} />
        </Card>
      ) : null}

    </Screen>
  );
}
