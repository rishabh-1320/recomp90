import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { eveningFallback, missedGymOptions, type DaySlot, type PlannedDay, type TemplateId } from '@/engine';
import { getCheckIn, saveCheckIn, setOverrides } from '@/data/repo';
import { useEngine } from '@/state/engine';
import { setMode } from '@/state/modes';
import { dayNumber } from '@/state/stats';
import { Btn, Card, Loading, Option, PageHeader, Screen, Stepper, T, Title } from '@/ui/kit';
import { C } from '@/ui/theme';
import { longDate } from '@/ui/format';
import type { IconName } from '@/ui/icons';

type Pick = 'short' | 'off' | 'move' | 'tonight' | 'travel' | 'sick' | 'skip';

/** Adjust today: short on time, feeling off, move, train tonight, travelling, sick. */
export default function AdjustToday() {
  const db = useSQLiteContext();
  const { input, output, refresh } = useEngine();
  const [pick, setPick] = useState<Pick | null>(null);
  const [offRest, setOffRest] = useState(false);
  const [finish, setFinish] = useState(20);
  const [bed, setBed] = useState(23);
  if (!input || !output) return <Loading />;
  const day = output.week.find((d) => d.date === output.today) as PlannedDay;
  const gym = day.slot.kind === 'gym' && day.status !== 'done' && day.status !== 'skipped';
  const run = day.slot.kind === 'run' && day.status !== 'done' && day.status !== 'skipped';
  const tid = gym ? (day.slot as { templateId: TemplateId }).templateId : null;
  const gymDates = output.week.filter((d) => d.slot.kind === 'gym' && d.date !== day.date && (d.status === 'done' || d.status === 'planned')).map((d) => d.date);
  const move = tid ? missedGymOptions({ missedDate: day.date, templateId: tid, layout: input.profile.weekLayout, restDay: input.profile.restDay, gymDates }).find((o) => o.id === 'shift') : undefined;
  const ev = eveningFallback({ finishHour: finish, bedHour: bed });

  const done = async (fn: () => Promise<unknown>) => {
    await fn();
    await refresh();
    router.replace('/');
  };

  const options: { id: Pick; title: string; sub: string; icon: IconName; show: boolean }[] = [
    { id: 'short', title: 'Short on time', sub: '35-minute version · main lifts only', icon: 'clock', show: gym },
    { id: 'off', title: 'Feeling off', sub: 'Lighter session or rest', icon: 'moon', show: gym },
    { id: 'move', title: 'Move to tomorrow', sub: move ? `${move.label} · the week reshuffles safely` : 'No safe day left this week', icon: 'calendar', show: gym },
    { id: 'tonight', title: 'Train tonight', sub: 'Allowed if you finish 3 h before bed', icon: 'moon', show: gym },
    { id: 'skip', title: run ? 'Skip today’s run' : 'Skip today’s workout', sub: 'Stay on track with the rest of the week', icon: 'close', show: gym || run },
    { id: 'travel', title: 'Travelling', sub: 'Hotel gym or bodyweight', icon: 'cloud', show: true },
    { id: 'sick', title: 'Sick', sub: 'Pause training, keep eating well', icon: 'pain', show: true },
  ];

  const orig: DaySlot = day.slot;
  const confirm = async () => {
    switch (pick) {
      case 'short':
        router.replace({ pathname: '/workout/preview', params: { date: day.date, short: '1' } });
        return;
      case 'off':
        if (offRest) return done(() => setOverrides(db, { [day.date]: { slot: orig, reason: 'skipped', note: 'Feeling off' } }));
        return done(async () => {
          const c = (await getCheckIn(db, day.date)) ?? { date: day.date };
          await saveCheckIn(db, { ...c, readiness: 'yellow' });
        });
      case 'move':
        if (!move?.toDate) return;
        return done(() => setOverrides(db, { [day.date]: { slot: orig, reason: 'movedAway' }, [move.toDate!]: { slot: orig, reason: 'movedHere', note: 'Moved from today' } }));
      case 'tonight':
        router.replace({ pathname: '/workout/preview', params: { date: day.date, evening: '1' } });
        return;
      case 'skip':
        return done(() => setOverrides(db, { [day.date]: { slot: orig, reason: 'skipped' } }));
      case 'travel':
        return done(() => setMode(db, 'travel', day.date));
      case 'sick':
        return done(() => setMode(db, 'sick', day.date));
    }
  };

  const detail = (() => {
    switch (pick) {
      case 'short':
        return 'Main lifts only, fewer sets. Counts as a full session for your week.';
      case 'off':
        return null;
      case 'move':
        return move ? `${move.explanation} Rules: no two full-body days in a row, Monday stays rest.` : 'No safe day left this week. Skip it instead: 2 of 3 lifts plus runs keep about 90% of progress.';
      case 'tonight':
        return null;
      case 'skip':
        return run ? 'The long run is protected. Next week builds from what you did.' : 'Marked skipped. The rest of the week stays the same.';
      case 'travel':
        return 'Workouts switch to 30-minute hotel-gym or bodyweight versions for 5 days. The program week pauses. Turn it off in Coach.';
      case 'sick':
        return 'Training pauses for 3 days. Eat well, sleep, walk if you feel okay. Gap rules ease you back in.';
      default:
        return null;
    }
  })();

  return (
    <Screen header={<PageHeader close over={`${longDate(day.date)} · Day ${dayNumber(input)}`} />} footer={pick ? <Btn title={pick === 'short' || pick === 'tonight' ? 'Begin' : 'Confirm'} disabled={(pick === 'move' && !move) || (pick === 'tonight' && !ev.allowed)} onPress={confirm} /> : undefined}>
      <Title eyebrow={day.session ? `Next · ${day.session.name}` : day.slot.kind === 'run' ? 'Run day' : 'Rest day'} title="Change today’s plan" />
      <View style={{ gap: 10 }}>
        {options
          .filter((o) => o.show)
          .map((o) => (
            <Option key={o.id} icon={o.icon} title={o.title} sub={o.sub} selected={pick === o.id} onPress={() => setPick(o.id)} />
          ))}
      </View>
      {pick === 'off' ? (
        <Card>
          <Option title="Lighter session" sub="One set less per exercise, same weights" selected={!offRest} onPress={() => setOffRest(false)} />
          <Option title="Rest today" sub="Skip it. Mobility and a walk instead." selected={offRest} onPress={() => setOffRest(true)} />
        </Card>
      ) : null}
      {pick === 'tonight' ? (
        <Card title="3 checks">
          <T k="small">Finish by (24 h clock)</T>
          <Stepper value={finish} step={0.5} min={12} onChange={setFinish} unit="h" />
          <T k="small">Bedtime</T>
          <Stepper value={bed} step={0.5} min={18} onChange={setBed} unit="h" />
          <T k="small" color={ev.allowed ? C.accent : C.red}>
            {ev.explanation}
          </T>
        </Card>
      ) : null}
      {detail ? (
        <Card>
          <T k="small" color={C.soft}>
            {detail}
          </T>
        </Card>
      ) : null}
    </Screen>
  );
}
