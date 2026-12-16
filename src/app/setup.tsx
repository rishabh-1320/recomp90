import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { addDays, type Profile } from '@/engine';
import { getProfile, saveProfile, setFlag, today } from '@/data/repo';
import { useEngine } from '@/state/engine';
import { Btn, Card, ListRow, Loading, Meter, Option, PageHeader, Q, Screen, Sep, Stepper, T, Title, WeekStrip } from '@/ui/kit';
import { longDate, n0 } from '@/ui/format';
import { C } from '@/ui/theme';

const WD = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const ORDER = [1, 2, 3, 4, 5, 6, 0];
const PACES = [
  { rate: 0.0025, title: 'Slow', sub: 'Keep strength rising fastest' },
  { rate: 0.005, title: 'Steady', sub: 'Lose fat, keep muscle · recommended' },
  { rate: 0.0075, title: 'Fast', sub: 'Harder to keep strength' },
];

/** Setup: step 1 About you, step 2 Your plan. Pre-filled from the PRD defaults. */
export default function Setup() {
  const db = useSQLiteContext();
  const engine = useEngine();
  const [step, setStep] = useState<1 | 2>(1);
  const [p, setP] = useState<Profile | null>(null);
  const [start, setStart] = useState(today());

  useEffect(() => {
    getProfile(db).then(setP);
  }, [db]);
  if (!p) return <Loading />;
  const age = new Date().getFullYear() - p.birthYear;
  const weekStrip = ORDER.map((d) => {
    const s = p.weekLayout[d];
    return { key: String(d), top: WD[d], bottom: s.kind === 'gym' ? 'Gym' : s.kind === 'run' ? 'Run' : 'Rest' };
  });

  const next = async () => {
    await saveProfile(db, { ...p, programStart: start });
    await engine.refresh();
    setStep(2);
  };
  const begin = async () => {
    await setFlag(db, 'welcomeDone', '1');
    router.replace('/');
  };

  if (step === 1)
    return (
      <Screen header={<PageHeader over="Step 1 of 2" />} footer={<Btn title="Next" onPress={next} />}>
        <Title eyebrow="Pre-filled from your plan. Check and edit." title="About you" />
        <Card>
          <Q>Age</Q>
          <Stepper value={age} step={1} onChange={(v) => setP({ ...p, birthYear: new Date().getFullYear() - Math.round(v) })} unit="years" />
          <Q>Height</Q>
          <Stepper value={p.heightCm} step={1} onChange={(v) => setP({ ...p, heightCm: v })} unit="cm" />
          <Q>Weight</Q>
          <Stepper value={p.startWeightKg} step={0.5} onChange={(v) => setP({ ...p, startWeightKg: v })} unit="kg" />
        </Card>
        <Card title="Goal">
          {PACES.map((o) => (
            <Option key={o.rate} title={`${o.title} · ${(o.rate * p.startWeightKg).toFixed(1)} kg a week`} sub={o.sub} selected={Math.abs(p.lossRatePerWeek - o.rate) < 0.0001} onPress={() => setP({ ...p, lossRatePerWeek: o.rate })} />
          ))}
        </Card>
        <Card title="Start date">
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Btn grow small kind={start === today() ? 'primary' : 'secondary'} title="Today" onPress={() => setStart(today())} />
            <Btn grow small kind={start === addDays(today(), 1) ? 'primary' : 'secondary'} title="Tomorrow" onPress={() => setStart(addDays(today(), 1))} />
          </View>
          <T k="small" color={C.muted}>
            {longDate(start)}
          </T>
        </Card>
        <Card title="Your training week">
          <WeekStrip days={weekStrip} />
          <T k="small" color={C.muted}>
            Gym 8–9 AM · Runs 7 AM · Monday rest. Change it later in Coach.
          </T>
        </Card>
      </Screen>
    );

  const out = engine.output;
  if (!out) return <Loading />;
  const gym = out.week.find((d) => d.slot.kind !== 'run') ?? out.week[0];
  const run = out.week.find((d) => d.slot.kind === 'run');
  const gymDays = out.week.filter((d) => d.slot.kind === 'gym').map((d) => longDate(d.date).slice(0, 3));
  const runDays = out.week.filter((d) => d.slot.kind === 'run').map((d) => longDate(d.date).slice(0, 3));

  return (
    <Screen header={<PageHeader over="Step 2 of 2" onBack={() => setStep(1)} />} footer={<Btn title="Start Day 1" onPress={begin} />}>
      <Title eyebrow="Built from your details" title="Your plan" />
      <Card>
        <Meter label="Daily calories" value={gym.kcalTarget} target={gym.kcalTarget} unit="kcal" color={C.violet} note={run ? `${n0(run.kcalTarget)} on run days` : undefined} fmt={n0} />
        <Meter label="Daily protein" value={gym.proteinTarget} target={gym.proteinTarget} unit="g" color={C.accent} note={`About ${(gym.proteinTarget / p.startWeightKg).toFixed(1)} g per kg`} fmt={(v) => String(v)} />
      </Card>
      <Card pad={false}>
        <ListRow icon="calendar" title="Week 1: baseline" sub="Easy tests to find your starting numbers" />
        <Sep />
        <ListRow icon="train" title="Gym: Full Body A, B, C" sub={`${gymDays.join(', ')} · 55 min`} />
        <Sep />
        <ListRow icon="run" title="Runs: easy, tempo, long" sub={runDays.join(', ')} />
        <Sep />
        <ListRow icon="food" title="Food: eggetarian Indian" sub="6 meals · change anytime" />
      </Card>
    </Screen>
  );
}
