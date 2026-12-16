import { useState } from 'react';
import { Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { EXERCISES, PATTERN_NAME, getExercise, howTo, musclesWorked } from '@/engine';
import { useEngine } from '@/state/engine';
import { bestSet } from '@/state/stats';
import { Card, Hero, Loading, PageHeader, Screen, Seg, Stat, T, Tag, Title } from '@/ui/kit';
import { ExPic } from '@/ui/icons';
import { C, F } from '@/ui/theme';
import { kg } from '@/ui/format';

const LOAD_NAME = { barbell: 'barbell', dumbbell: 'dumbbells', machine: 'machine', cable: 'cable', bodyweight: 'bodyweight', assisted: 'assisted machine' } as const;

/** Exercise detail: how to do it, then safety and your history. */
export default function ExerciseDetail() {
  const { id, tab } = useLocalSearchParams<{ id: string; tab?: string }>();
  const { input } = useEngine();
  const [view, setView] = useState<'how' | 'safety'>(tab === 'safety' ? 'safety' : 'how');
  if (!EXERCISES[id]) return <Loading />;
  const ex = getExercise(id);
  const h = howTo(ex);
  const muscles = musclesWorked(ex);
  const sessions = input?.sessions.filter((s) => s.sets.some((x) => x.exerciseId === id)) ?? [];
  let best: { w: number; r: number; e1: number } | null = null;
  if (input)
    for (const s of sessions) {
      const b = bestSet(
        s.sets.filter((x) => x.exerciseId === id),
        input,
        s.date,
      );
      if (b && (!best || b.e1 > best.e1)) best = { w: b.set.weightKg, r: b.set.reps, e1: b.e1 };
    }
  const last = sessions.at(-1);
  const lastTop = last ? Math.max(...last.sets.filter((x) => x.exerciseId === id).map((x) => x.weightKg)) : null;
  const alts = [...ex.swaps.tier1, ...ex.swaps.tier2].filter((x) => EXERCISES[x]).map((x) => getExercise(x).name);

  return (
    <Screen header={<PageHeader title={ex.name} />}>
      <Hero>
        <View style={{ alignItems: 'center', paddingVertical: 8 }}>
          <ExPic pattern={ex.pattern} size={150} />
        </View>
      </Hero>
      <Title eyebrow={`${PATTERN_NAME[ex.pattern]} · ${LOAD_NAME[ex.loadType]}`} title={ex.name} />
      <Seg
        value={view}
        onChange={setView}
        options={[
          { value: 'how', label: 'How to' },
          { value: 'safety', label: 'Safety and history' },
        ]}
      />
      {view === 'how' ? (
        <>
          <Card title="Muscles worked">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {muscles.map((m) => (
                <Tag key={m.name} text={m.name} color={m.main ? C.accent : C.muted} />
              ))}
            </View>
            <T k="muted">Teal = main muscles</T>
          </Card>
          <Card title="How to do it">
            {h.steps.map((s, i) => (
              <View key={s} style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
                <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(94,234,212,0.14)', alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ color: C.tealLight, fontFamily: F.head, fontSize: 14 }}>{i + 1}</Text>
                </View>
                <T k="small" style={{ flex: 1, lineHeight: 21 }}>
                  {s}
                </T>
              </View>
            ))}
            {ex.cue ? <T k="muted">Coach cue: {ex.cue}</T> : null}
          </Card>
        </>
      ) : (
        <>
          <Card title="Form cues">
            <T k="small">{h.cues}</T>
          </Card>
          <Card title="Common mistakes">
            {h.mistakes.map((m) => (
              <View key={m.what} style={{ gap: 2 }}>
                <T k="small" style={{ fontFamily: F.semi }}>
                  {m.what}
                </T>
                <T k="muted">{m.fix}</T>
              </View>
            ))}
          </Card>
          <Card accent={C.red}>
            <T k="small">
              <Text style={{ color: C.red, fontFamily: F.semi }}>Caution. </Text>
              {h.caution}
            </T>
          </Card>
          <Card>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Stat label="Your best" value={best ? `${best.w} kg` : '–'} note={best ? `${best.r} reps` : 'No sets yet'} />
              <Stat label="Est. max" value={best ? Math.round(best.e1) : '–'} unit={best ? 'kg' : undefined} />
              <Stat label="Last time" value={lastTop != null ? lastTop : '–'} unit={lastTop != null ? 'kg' : undefined} />
            </View>
          </Card>
          {alts.length ? (
            <Card title="Alternatives">
              <T k="small">{alts.join(' · ')}</T>
            </Card>
          ) : null}
          {sessions.length ? (
            <Card title="History">
              {sessions
                .slice(-6)
                .reverse()
                .map((s) => {
                  const xs = s.sets.filter((x) => x.exerciseId === id && !x.warmup);
                  const top = Math.max(...xs.map((x) => x.weightKg));
                  return (
                    <View key={s.id} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <T k="small">{s.date.slice(5).split('-').reverse().join('/')}</T>
                      <T k="muted">
                        {xs.length} sets · best {Math.max(...xs.map((x) => x.reps))} reps · {kg(top)}
                      </T>
                    </View>
                  );
                })}
            </Card>
          ) : null}
        </>
      )}
    </Screen>
  );
}
