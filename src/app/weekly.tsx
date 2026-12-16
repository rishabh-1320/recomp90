import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { WEEKDAY_NAMES, addDays, weekStart } from '@/engine';
import { saveCheckIn, saveMeasurement, setFlag, setKv, today } from '@/data/repo';
import { useEngine } from '@/state/engine';
import { currentWeight, weightSeries } from '@/state/stats';
import { Btn, Card, Chip, Loading, Meter, Num, PageHeader, Q, Scale5, Screen, Stepper, T, Title, WeekStrip } from '@/ui/kit';
import { C } from '@/ui/theme';

const UPCOMING = ['Travel', 'Busy at work', 'Late nights', 'Wedding or party', 'Nothing special'];

/** Monday check-in: weight, waist, how hard; last week's compliance; next week. */
export default function WeeklyCheckIn() {
  const db = useSQLiteContext();
  const { input, output, refresh } = useEngine();
  const [step, setStep] = useState(1);
  const date = today();
  const todayCi = input?.checkIns.find((c) => c.date === date);
  const lastW = input ? [...input.checkIns].reverse().find((c) => c.weightKg != null)?.weightKg ?? input.profile.startWeightKg : 90;
  const lastWaist = input ? [...input.measurements].reverse().find((m) => m.waistCm != null) : undefined;
  const [weight, setWeight] = useState<number>(todayCi?.weightKg ?? lastW);
  const [waist, setWaist] = useState<number>(lastWaist?.waistCm ?? 95);
  const [editWaist, setEditWaist] = useState(false);
  const [hard, setHard] = useState<number | null>(null);
  const [up, setUp] = useState<string[]>([]);
  if (!input || !output) return <Loading />;

  const ws = weekStart(date);
  const from = addDays(ws, -7);
  const to = addDays(ws, -1);
  const series = weightSeries(input);
  const prevAvg = series.filter((p) => p.date <= to && p.date >= from).at(-1)?.avg ?? null;
  const avg = currentWeight(input);
  const delta = prevAvg != null ? avg - prevAvg : null;
  const waistDue = !lastWaist || lastWaist.date <= addDays(date, -13);
  const gymDone = input.sessions.filter((s) => s.date >= from && s.date <= to).length;
  const runsDone = input.runs.filter((r) => r.date >= from && r.date <= to).length;
  const gymPlan = input.profile.weekLayout.filter((d) => d.kind === 'gym').length;
  const runPlan = input.profile.weekLayout.filter((d) => d.kind === 'run').length;
  const foodDays = input.checkIns.filter((c) => c.date >= from && c.date <= to && c.intakeKcal != null).length;
  const proteinDays = input.checkIns.filter((c) => c.date >= from && c.date <= to && (c.proteinG ?? 0) >= input.profile.proteinTargetG * 0.95).length;
  const goal = Math.round(input.profile.startWeightKg * input.profile.lossRatePerWeek * 10) / 10;

  const finish = async () => {
    await saveCheckIn(db, { ...(todayCi ?? { date }), date, weightKg: weight });
    if (editWaist || waistDue) await saveMeasurement(db, { date, waistCm: waist });
    await setKv(db, `weeklyAnswers:${ws}`, { hard, upcoming: up });
    if (up.includes('Travel')) await setFlag(db, 'travelNext', ws);
    await setFlag(db, `weekly:${ws}`, 'done');
    await refresh();
    router.replace('/');
  };

  const header = <PageHeader over={`Step ${step} of 3`} title={`Week ${Math.max(1, output.programWeek - 1)} → week ${output.programWeek}`} onBack={() => (step > 1 ? setStep(step - 1) : router.back())} />;

  if (step === 1)
    return (
      <Screen header={header} footer={<Btn title="Next" disabled={hard == null} onPress={() => setStep(2)} />}>
        <Title title="Weekly check-in" />
        <Card>
          <Q sub={todayCi?.weightKg ? 'From scale · today' : 'Fasted, after the toilet'}>Today’s weight</Q>
          <View style={{ alignItems: 'center' }}>
            <Stepper big value={weight} step={0.1} onChange={setWeight} unit="kg" format={(v) => v.toFixed(1)} />
          </View>
          <T k="muted">
            Weekly average {avg.toFixed(1)} kg{delta != null ? ` · ${delta <= 0 ? 'down' : 'up'} ${Math.abs(delta).toFixed(1)} kg` : ''}. Goal is {goal} kg a week.
          </T>
        </Card>
        <Card title="Waist at belly button" link={waistDue ? undefined : editWaist ? 'Done' : 'Edit'} onLink={() => setEditWaist(!editWaist)}>
          {waistDue || editWaist ? (
            <View style={{ alignItems: 'center' }}>
              <Stepper big value={waist} step={0.5} onChange={setWaist} unit="cm" format={(v) => v.toFixed(1)} />
            </View>
          ) : (
            <Num value={waist.toFixed(1)} unit="cm" />
          )}
          <T k="muted">Measured every 2 weeks.{lastWaist && !waistDue ? ' Next one due next Monday.' : ' Due today.'}</T>
        </Card>
        <Card>
          <Q>How hard was last week?</Q>
          <Scale5 value={hard} onChange={setHard} low="Too easy" high="Too hard" />
        </Card>
      </Screen>
    );

  if (step === 2)
    return (
      <Screen header={header} footer={<Btn title="Next" onPress={() => setStep(3)} />}>
        <Title title="How last week went" sub="Counted from your logs." />
        <Card>
          <Meter label="Gym sessions" value={gymDone} target={gymPlan} unit="done" color={C.accent} />
          <Meter label="Runs" value={runsDone} target={runPlan} unit="done" color={C.blue} />
          <Meter label="Food logged" value={foodDays} target={7} unit="days" color={C.violet} />
          <Meter label="Protein target hit" value={proteinDays} target={7} unit="days" color={C.accent} />
        </Card>
        <Card>
          <Q sub="We plan around it">Anything coming up this week?</Q>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {UPCOMING.map((u) => (
              <Chip key={u} label={u} selected={up.includes(u)} onPress={() => setUp(up.includes(u) ? up.filter((x) => x !== u) : [...up, u])} />
            ))}
          </View>
        </Card>
      </Screen>
    );

  const next = output.week;
  const changes = output.decisions.filter((d) => d.tier <= 4).slice(0, 4);
  return (
    <Screen header={header} footer={<Btn title="Set next week" onPress={finish} />}>
      <Title title={`Week ${output.programWeek}`} sub="Your plan for the next 7 days." />
      <Card>
        <WeekStrip days={next.map((d) => ({ key: d.date, top: WEEKDAY_NAMES[d.weekday], mid: d.slot.kind === 'gym' ? d.slot.templateId : undefined, bottom: d.slot.kind === 'gym' ? 'Gym' : d.slot.kind === 'run' ? (d.slot.runType === 'long' ? 'Long' : d.slot.runType === 'tempo' ? 'Tempo' : 'Easy') : 'Rest', today: d.date === date }))} />
      </Card>
      <Card title="Targets">
        <T k="small">
          {next[0]?.kcalTarget.toLocaleString('en-IN')} kcal on gym and rest days · {input.profile.proteinTargetG} g protein
        </T>
        <T k="muted">{output.energy.explanation}</T>
      </Card>
      {changes.length ? (
        <Card title="Coach changes">
          {changes.map((c, i) => (
            <T key={i} k="small">
              {c.explanation}
            </T>
          ))}
        </Card>
      ) : null}
      {up.includes('Travel') ? (
        <Card accent={C.blue}>
          <T k="small">Travel noted. Turn on Travel mode in Coach on the day you leave for hotel-gym workouts.</T>
        </Card>
      ) : null}
    </Screen>
  );
}
