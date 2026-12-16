import { router } from 'expo-router';
import { getExercise, type PlannedDay } from '@/engine';
import { useEngine } from '@/state/engine';
import { Btn, Card, Hero, ListRow, Loading, PageHeader, Screen, Sep, T } from '@/ui/kit';
import { ExPic } from '@/ui/icons';
import { C } from '@/ui/theme';
import { kg } from '@/ui/format';

const RESULT = {
  green: { title: 'You’re ready', sub: 'Train as planned.' },
  yellow: { title: 'Take it lighter', sub: 'One set less per exercise. Same weights.' },
  red: { title: 'Recovery day', sub: 'Mobility and a walk instead. Training resumes tomorrow.' },
} as const;

export default function CheckInResult() {
  const { output, input } = useEngine();
  if (!output || !input) return <Loading />;
  const r = output.readinessToday;
  const color = r?.color ?? 'green';
  const day = output.week.find((d) => d.date === output.today) as PlannedDay;
  const s = day.session;
  const ci = input.checkIns.find((c) => c.date === output.today);
  const summary = [ci?.sleepHours != null ? (ci.sleepHours >= 7 ? 'Good sleep' : 'Short sleep') : null, ci?.energy != null ? (ci.energy >= 4 ? 'high energy' : ci.energy <= 2 ? 'low energy' : 'okay energy') : null].filter(Boolean).join(', ');
  const up = s?.exercises.find((e) => e.loadKg != null && e.last?.length && e.loadKg > Math.max(...e.last.map((l) => l.weightKg)));
  return (
    <Screen header={<PageHeader close onBack={() => router.replace('/')} />} footer={<Btn title="Go to today" onPress={() => router.replace('/')} />}>
      <Hero eyebrow={r ? `Readiness ${r.score}` : 'Check-in saved'} title={RESULT[color].title} sub={`${summary ? summary + '. ' : ''}${RESULT[color].sub}`} tone={color === 'red' ? 'warn' : 'glow'} />
      {s ? (
        <Card title="What this means" pad={false}>
          <ListRow icon="train" title={`${s.name} ${color === 'green' ? 'as planned' : color === 'yellow' ? 'lighter' : 'moved'}`} sub={`${s.exercises.length} exercises · ${s.estimatedMinutes} min`} chevron={false} />
          {up ? (
            <>
              <Sep />
              <ListRow pic={<ExPic pattern={getExercise(up.exerciseId).pattern} size={44} />} title={`${getExercise(up.exerciseId).name} goes up to ${kg(up.loadKg)}`} sub="You hit all reps last time" chevron={false} />
            </>
          ) : null}
        </Card>
      ) : (
        <Card>
          <T k="small">No gym today. Eat to plan and keep moving.</T>
        </Card>
      )}
      {r?.reasons.length ? (
        <Card title="Why">
          {r.reasons.map((x) => (
            <T key={x} k="small">
              {x}
            </T>
          ))}
        </Card>
      ) : null}
      <Card title="Other results">
        {(['green', 'yellow', 'red'] as const)
          .filter((c) => c !== color)
          .map((c) => (
            <T key={c} k="small" color={C.soft}>
              {RESULT[c].title}: {RESULT[c].sub}
            </T>
          ))}
      </Card>
    </Screen>
  );
}
