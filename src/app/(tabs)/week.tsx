import { useCallback } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { EXERCISES, WEEKDAY_NAMES, getExercise, type PlannedDay } from '@/engine';
import { useEngine } from '@/state/engine';
import { RUN_NAME } from '@/state/stats';
import { Btn, Card, ErrorState, Hero, ListRow, Loading, Num, Screen, Sep, TopBar, WeekStrip } from '@/ui/kit';
import { C } from '@/ui/theme';
import { clock, dayMonth, hhmmToMin } from '@/ui/format';

const short = (n: string) => n.replace(/^(Barbell|Dumbbell|Assisted)\s+/i, '').replace(/\s*\(.*\)/, '').split(' ').slice(0, 2).join(' ').toLowerCase();

/** Train home: this week, next session, history and library. */
export default function TrainHome() {
  const { output, input, refresh, error, active } = useEngine();
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );
  if (error) return <ErrorState message={error} onRetry={refresh} />;
  if (!output || !input) return <Loading />;
  const week = output.week;
  const trainDays = week.filter((d) => d.slot.kind !== 'rest');
  const doneN = trainDays.filter((d) => d.status === 'done').length;
  const next: PlannedDay | undefined = week.find((d) => d.date >= output.today && d.slot.kind === 'gym' && d.status !== 'done' && d.status !== 'skipped' && d.session);
  const isToday = next?.date === output.today;
  const s = next?.session;
  const names = s ? s.exercises.slice(0, 3).map((e) => short(getExercise(e.exerciseId).name)) : [];
  const runsN = input.runs.length;

  return (
    <Screen tabs>
      <TopBar over={`${dayMonth(week[0].date).replace(/ \w+$/, '')}–${dayMonth(week[6].date)}`} title={`Week ${output.programWeek}`} pill={`${doneN} of ${trainDays.length} done`} />
      <WeekStrip
        days={week.map((d) => ({
          key: d.date,
          top: WEEKDAY_NAMES[d.weekday],
          mid: d.slot.kind === 'gym' ? d.slot.templateId : undefined,
          bottom: d.slot.kind === 'gym' ? 'Gym' : d.slot.kind === 'run' ? (d.slot.runType === 'easy' ? 'Easy' : d.slot.runType === 'tempo' ? 'Tempo' : 'Long') : 'Rest',
          today: d.date === output.today,
          done: d.status === 'done' && d.slot.kind !== 'rest',
          missed: d.status === 'missed',
          onPress: d.slot.kind === 'gym' && d.date >= output.today ? () => router.push({ pathname: '/workout/preview', params: { date: d.date } }) : undefined,
        }))}
      />
      {active ? (
        <Hero eyebrow="In progress" title={JSON.parse(active.plan ?? '{}').name ?? 'Workout'} sub="Saved set by set.">
          <Btn title="Resume workout" style={{ alignSelf: 'flex-start' }} onPress={() => router.push({ pathname: '/workout/[id]', params: { id: active.id } })} />
        </Hero>
      ) : s && next ? (
        <Hero eyebrow={`${isToday ? 'Today' : WEEKDAY_NAMES[next.weekday]} · ${clock(hhmmToMin(input.profile.gymStart), true)}`} title={s.name} sub={`${names.join(', ').replace(/^./, (c) => c.toUpperCase())} and more · ${s.estimatedMinutes} min`}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Btn title="See workout" onPress={() => router.push({ pathname: '/workout/preview', params: { date: next.date } })} />
              {isToday ? <Btn kind="secondary" title="Log after" onPress={() => router.push({ pathname: '/workout/after', params: { date: next.date } })} /> : null}
            </View>
            <Num value={s.exercises.length} unit="exercises" size={22} unitSize={12} />
          </View>
        </Hero>
      ) : (
        <Hero eyebrow="This week" title="All gym sessions done" sub="Great week. Runs and rest finish it off." />
      )}
      <Card pad={false}>
        <ListRow icon="run" iconColor={C.blue} title="Log a run" sub="From your watch, or type it in" onPress={() => router.push('/run-log')} />
        <Sep />
        <ListRow icon="list" title="Workout history" sub={`${input.sessions.length} workouts · ${runsN} runs`} onPress={() => router.push('/history')} />
        <Sep />
        <ListRow icon="book" iconColor={C.violet} title="Exercise library" sub={`${Object.keys(EXERCISES).length} exercises with how-to`} onPress={() => router.push('/library')} />
      </Card>
      {week
        .filter((d) => d.run && d.date >= output.today && d.status !== 'done')
        .slice(0, 1)
        .map((d) => (
          <Card key={d.date} pad={false}>
            <ListRow icon="run" iconColor={C.blue} title={`Next run · ${WEEKDAY_NAMES[d.weekday]}`} sub={`${RUN_NAME[d.run!.runType]} · ${d.run!.distanceKm} km${d.run!.runWalk ? ' · run-walk is fine' : ''}`} onPress={() => router.push({ pathname: '/run-log', params: { date: d.date, type: d.run!.runType, km: String(d.run!.distanceKm) } })} />
          </Card>
        ))}
    </Screen>
  );
}
