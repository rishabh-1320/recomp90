import { useCallback, useState } from 'react';
import { Share, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { addDays, getExercise, planSession } from '@/engine';
import { getMealLogs, today } from '@/data/repo';
import { logMeal, planEntries } from '@/data/food';
import { useEngine } from '@/state/engine';
import { planFor } from '@/state/foodDay';
import { getDayNutrition } from '@/data/repo';
import { byExercise, newBests } from '@/state/stats';
import { Btn, Card, Hero, ListRow, Loading, PageHeader, Screen, Sep, Stat } from '@/ui/kit';
import { ExPic } from '@/ui/icons';

const clean = (n: string) => n.replace(/\s*\(.*\)/, '').replace(/^Barbell /, '');

/** Workout summary: time, sets, new bests, next session targets. */
export default function WorkoutSummary() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const engine = useEngine();
  const { input } = engine;
  const [shakeDone, setShakeDone] = useState(true);
  useFocusEffect(
    useCallback(() => {
      getMealLogs(db, today()).then((ls) => setShakeDone(ls.some((l) => l.slot === 'postGym')));
    }, [db]),
  );
  const s = input?.sessions.find((x) => x.id === id);
  if (!input || !s) return <Loading />;
  const bests = newBests(input, s);
  const groups = byExercise(s);
  const next = s.templateId ? planSession(input, { date: addDays(s.date, 7), templateId: s.templateId }) : null;
  const nextLines = (next?.exercises ?? [])
    .map((e) => {
      const g = groups.find((x) => x.exerciseId === e.exerciseId);
      if (!g || e.loadKg == null) return null;
      const ex = getExercise(e.exerciseId);
      if (ex.loadType === 'bodyweight') return null;
      const up = e.loadKg > g.topWeight;
      return { id: e.exerciseId, name: clean(ex.name), line: up ? `Go up to ${e.loadKg} kg` : e.loadKg < g.topWeight ? `Drop to ${e.loadKg} kg, build back` : `Stay at ${e.loadKg} kg, aim for ${Math.min(e.repMax, g.bestReps + 1)} reps`, up };
    })
    .filter((x): x is NonNullable<typeof x> => !!x)
    .sort((a, b) => Number(b.up) - Number(a.up))
    .slice(0, 4);
  const sets = s.sets.filter((x) => !x.warmup).length;
  const name = s.templateId ? `Full Body ${s.templateId}` : 'Workout';

  const share = () =>
    Share.share({ message: `${name} done · ${s.durationMin ?? '–'} min · ${sets} sets${bests.length ? ` · ${bests.length} new bests: ${bests.map((b) => `${clean(getExercise(b.exerciseId).name)} ${b.weightKg} kg × ${b.reps}`).join(', ')}` : ''}` });

  const logShake = async () => {
    const dn = await getDayNutrition(db, today());
    const built = planFor(engine, today(), dn);
    const m = built?.plan.meals.find((x) => x.slot === 'postGym');
    if (m) await logMeal(db, today(), 'postGym', planEntries(today(), m), 'planned', m.item.id);
    await engine.refresh();
    router.replace('/');
  };

  return (
    <Screen
      header={<PageHeader close action="Share" onAction={share} onBack={() => router.replace('/')} />}
      footer={
        <View style={{ gap: 8 }}>
          <Btn title="Done" onPress={() => router.replace('/')} />
          {!shakeDone && s.date === today() ? <Btn kind="secondary" title="Log protein shake" onPress={logShake} /> : null}
        </View>
      }>
      <Hero eyebrow={`${name} · done`} title={bests.length ? 'Great session' : 'Session saved'}>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Stat label="Time" value={s.durationMin ?? '–'} unit="min" />
          <Stat label="Sets" value={sets} />
          <Stat label="Bests" value={bests.length} unit="new" />
        </View>
      </Hero>
      {bests.length ? (
        <Card title="New personal bests" pad={false}>
          {bests.map((b, i) => {
            const ex = getExercise(b.exerciseId);
            return (
              <View key={b.exerciseId}>
                {i ? <Sep /> : null}
                <ListRow pic={<ExPic pattern={ex.pattern} size={44} />} title={clean(ex.name)} sub={`${b.weightKg} kg × ${b.reps} reps${b.prevWeight != null && b.prevWeight !== b.weightKg ? ` · up from ${b.prevWeight} kg` : ''}`} chevron={false} />
              </View>
            );
          })}
        </Card>
      ) : null}
      {nextLines.length ? (
        <Card title="Next time" pad={false}>
          {nextLines.map((n, i) => (
            <View key={n.id}>
              {i ? <Sep /> : null}
              <ListRow pic={<ExPic pattern={getExercise(n.id).pattern} size={44} />} title={n.name} sub={n.line} chevron={false} />
            </View>
          ))}
        </Card>
      ) : null}
      <Card pad={false}>
        <ListRow icon="list" title="See every set" sub="Edit weights, reps or notes" onPress={() => router.push({ pathname: '/history/[id]', params: { id } })} />
      </Card>
    </Screen>
  );
}
