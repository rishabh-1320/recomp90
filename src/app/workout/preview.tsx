import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { PATTERN_NAME, getExercise, type PlannedDay } from '@/engine';
import { useEngine } from '@/state/engine';
import { begin, sessionFor, type Version } from '@/state/session';
import { currentMode } from '@/state/modes';
import { Btn, Card, ListRow, Loading, PageHeader, Screen, Seg, Sep, StatusPill, T, Title } from '@/ui/kit';
import { ExPic } from '@/ui/icons';
import { C } from '@/ui/theme';
import { prescriptionLine, weekdayLong } from '@/ui/format';

const READY = { green: { t: 'Ready', c: C.accent }, yellow: { t: 'Take it lighter', c: C.yellow }, red: { t: 'Recovery day', c: C.red } } as const;

/** Workout preview: pictures, plain sets and reps, Full or Short. */
export default function WorkoutPreview() {
  const db = useSQLiteContext();
  const p = useLocalSearchParams<{ date?: string; short?: string; evening?: string }>();
  const { input, output, refresh, active } = useEngine();
  const [version, setVersion] = useState<Version>(p.short ? 'short' : p.evening ? 'evening' : 'full');
  const [busy, setBusy] = useState(false);
  if (!input || !output) return <Loading />;
  const date = p.date ?? output.today;
  const day = output.week.find((d) => d.date === date) as PlannedDay | undefined;
  if (!day || day.slot.kind !== 'gym') return <Loading />;
  const tid = day.slot.templateId;
  const full = sessionFor(input, date, tid, version === 'short' ? 'full' : version);
  const shortS = sessionFor(input, date, tid, 'short');
  const s = version === 'short' ? shortS : full;
  const isToday = date === output.today;
  const ci = input.checkIns.find((c) => c.date === date);
  const rd = isToday ? output.readinessToday : null;
  const travel = currentMode(input.profile, output.today) === 'travel';
  const pair = (i: number) => {
    const g = s.exercises[i].supersetGroup;
    if (!g) return null;
    const other = s.exercises.find((e, j) => j !== i && e.supersetGroup === g);
    return other ? getExercise(other.exerciseId).name.replace(/\s*\(.*\)/, '').toLowerCase() : null;
  };

  const start = async () => {
    if (active) {
      router.replace({ pathname: '/workout/[id]', params: { id: active.id } });
      return;
    }
    setBusy(true);
    try {
      const id = await begin(db, s, 'live');
      await refresh();
      router.replace({ pathname: '/workout/warmup', params: { id } });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      header={<PageHeader title={isToday ? 'Ready' : 'Preview'} />}
      footer={isToday ? <Btn title={active ? 'Resume workout' : 'Start warm-up'} disabled={busy} onPress={start} /> : <Btn kind="secondary" title={`Starts on ${weekdayLong(date)}`} disabled onPress={() => {}} />}>
      <Title eyebrow={`${weekdayLong(date)} · ${s.estimatedMinutes} min${travel ? ' · travel mode' : ''}`} title={s.name} />
      {isToday ? (
        ci?.readiness && rd ? (
          <Card pad={false}>
            <ListRow icon="bolt" iconColor={READY[rd.color].c} title={`Check-in: ${READY[rd.color].t}`} sub={rd.color === 'green' ? 'Train as planned.' : rd.color === 'yellow' ? 'One set less per exercise.' : 'Mobility and a walk instead.'} onPress={() => router.push('/check-in-result')} />
          </Card>
        ) : (
          <Card pad={false}>
            <ListRow icon="bolt" title="Morning check-in first" sub="20 seconds. Sets today’s loads." onPress={() => router.push('/check-in')} />
          </Card>
        )
      ) : null}
      <Seg
        value={version === 'evening' ? 'full' : version}
        onChange={(v) => setVersion(v)}
        options={[
          { value: 'full', label: `Full · ${full.estimatedMinutes} min` },
          { value: 'short', label: `Short · ${shortS.estimatedMinutes} min` },
        ]}
      />
      <Card pad={false}>
        {s.exercises.map((e, i) => {
          const ex = getExercise(e.exerciseId);
          const pr = pair(i);
          return (
            <View key={e.slotExerciseId}>
              {i ? <Sep /> : null}
              <ListRow pic={<ExPic pattern={ex.pattern} />} title={ex.name} sub={`${prescriptionLine(e)}\n${PATTERN_NAME[ex.pattern]}${pr ? ` · paired with ${pr}` : ''}`} onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: ex.id } })} />
            </View>
          );
        })}
      </Card>
      <T k="muted">Tap an exercise to see how to do it.</T>
      {version === 'evening' ? <StatusPill text="Evening version: lighter legs before tomorrow’s run" color={C.violet} /> : null}
    </Screen>
  );
}
