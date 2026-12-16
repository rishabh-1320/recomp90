import { useCallback, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { addDays, defaultProfile, dietBreakDue, dislikedExercises, getExercise, LIGHT_LAYOUT, lowAdherence, weekStart } from '@/engine';
import { getFlag, getProfile, saveProfile, today } from '@/data/repo';
import { backupStatus, type BackupStatus } from '@/integrations/autobackup';
import { loadReminders } from '@/integrations/reminders';
import { useEngine } from '@/state/engine';
import { loadCoachLog, type Entry } from '@/state/coachlog';
import { currentMode, MODE_INFO, setMode, type ModeKind } from '@/state/modes';
import { Btn, Card, ErrorState, Hero, ListRow, Loading, Num, Screen, Seg, Sep, T, TopBar } from '@/ui/kit';
import { agoLabel, dayMonth } from '@/ui/format';
import { C } from '@/ui/theme';

const hm = (iso: string) => {
  const d = new Date(iso);
  return `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() < 12 ? 'AM' : 'PM'}`;
};

/** Coach home: this week's changes, mode, and the setup rows (devices, backup, reminders, profile). */
export default function CoachHome() {
  const db = useSQLiteContext();
  const { input, output, error, refresh } = useEngine();
  const [log, setLog] = useState<Entry[]>([]);
  const [backup, setBackup] = useState<BackupStatus | null>(null);
  const [remOn, setRemOn] = useState<number | null>(null);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [hcOn, setHcOn] = useState(false);

  useFocusEffect(
    useCallback(() => {
      (async () => {
        setLog(await loadCoachLog(db, 60));
        setBackup(await backupStatus(db));
        const on = !!(await getFlag(db, 'remindersOn'));
        setRemOn(on ? (await loadReminders(db)).filter((r) => r.enabled).length : 0);
        setLastSync(await getFlag(db, 'healthLastSync'));
        setHcOn(!!(await getFlag(db, 'healthConnect')));
      })();
    }, [db]),
  );

  if (error) return <ErrorState message={error} onRetry={refresh} />;
  if (!input || !output) return <Loading />;
  const p = input.profile;
  const mode = currentMode(p, input.today);
  const week = output.programWeek;
  const mon = weekStart(input.today);
  const thisWeek = log.filter((e) => e.date >= mon && e.date <= addDays(mon, 6));
  const paused = output.decisions.some((d) => d.ruleId === 'safety.pause');
  const offTrack = output.plateaus.length > 0 || paused;

  const disliked = dislikedExercises(input.sessions, input.today).filter((d) => !p.exerciseSwaps?.[d.exerciseId]);
  const isLight = JSON.stringify(p.weekLayout) === JSON.stringify(LIGHT_LAYOUT);
  const suggestLight = !isLight && lowAdherence(input);
  const onBreak = !!p.maintenanceUntil && p.maintenanceUntil >= input.today;
  const breakDue = !onBreak && dietBreakDue(input);

  const update = async (patch: Partial<typeof p>) => {
    const cur = await getProfile(db);
    await saveProfile(db, { ...cur, ...patch });
    await refresh();
  };
  const pickMode = async (k: ModeKind) => {
    await setMode(db, k, input.today);
    await refresh();
    setLog(await loadCoachLog(db, 60));
  };

  const backupSub = !backup || backup.state === 'off' ? 'Not set up' : backup.state === 'failed' ? 'Last backup failed' : backup.lastOk ? `${agoLabel(backup.lastOk.at, Date.now())}` : 'No backup yet';

  return (
    <Screen tabs>
      <TopBar over={`Week ${week}`} title="Coach" pill={`${MODE_INFO[mode].label} mode`} pillColor={mode === 'normal' ? C.tealLight : C.yellow} />

      <Hero eyebrow={`Coach · week ${week}`} title={paused ? 'Paused' : offTrack ? 'Needs a look' : 'On track'}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <Num value={String(thisWeek.length)} unit={`change${thisWeek.length === 1 ? '' : 's'} this week`} size={34} />
        </View>
        {thisWeek.length ? (
          <T k="small" color={C.soft} numberOfLines={2}>
            {thisWeek
              .slice(0, 3)
              .map((e) => e.title)
              .join(' · ')}
          </T>
        ) : (
          <T k="small" color={C.soft}>
            No changes yet this week. The plan runs as set.
          </T>
        )}
        <Btn small kind="secondary" title="See what changed" style={{ alignSelf: 'flex-start' }} onPress={() => router.push('/coach-log')} />
      </Hero>

      <Card title="Mode" link="Rules" onLink={() => router.push('/rules')}>
        <Seg options={(Object.keys(MODE_INFO) as ModeKind[]).map((k) => ({ value: k, label: MODE_INFO[k].label }))} value={mode} onChange={pickMode} />
        <T k="small" color={C.muted}>
          {mode === 'normal' ? MODE_INFO.normal.sub : `${MODE_INFO[mode].sub}. Until ${dayMonth(p.mode!.until)}.`}
        </T>
      </Card>

      {disliked.map((d) => (
        <Card key={d.exerciseId} accent={C.yellow} title={`You keep swapping ${getExercise(d.exerciseId).name}`}>
          <T k="small" color={C.muted}>{`Swapped ${d.count} times in 8 weeks, usually to ${getExercise(d.mostUsedSwap).name}.`}</T>
          <Btn small kind="secondary" title={`Always use ${getExercise(d.mostUsedSwap).name}`} onPress={() => update({ exerciseSwaps: { ...(p.exerciseSwaps ?? {}), [d.exerciseId]: { exerciseId: d.mostUsedSwap } } })} />
        </Card>
      ))}
      {suggestLight ? (
        <Card accent={C.yellow} title="Try a lighter week?">
          <T k="small" color={C.muted}>
            {"You've done under two-thirds of gym sessions for 3 weeks. 2 gym days + 2 runs you can keep beats a full plan you miss."}
          </T>
          <Btn small title="Switch to lighter week" onPress={() => update({ weekLayout: LIGHT_LAYOUT })} />
        </Card>
      ) : null}
      {breakDue ? (
        <Card accent={C.yellow} title="Diet break due">
          <T k="small" color={C.muted}>
            12+ weeks in a deficit. Two weeks at maintenance restores energy and training quality.
          </T>
          <Btn small title="Start 2-week diet break" onPress={() => update({ maintenanceUntil: addDays(today(), 13) })} />
        </Card>
      ) : null}
      {isLight ? (
        <Card title="Lighter week on">
          <Btn small kind="secondary" title="Back to the full week" onPress={() => update({ weekLayout: defaultProfile(p.programStart).weekLayout })} />
        </Card>
      ) : null}

      <Card pad={false}>
        <ListRow icon="watch" title="Devices" sub={hcOn ? (lastSync ? `Health Connect · synced ${hm(lastSync)}` : 'Health Connect on') : 'None · works without'} onPress={() => router.push('/devices')} />
        <Sep />
        <ListRow icon="cloud" iconColor={backup?.state === 'failed' ? C.red : undefined} title="Backup" sub={backupSub} rightColor={C.red} right={backup?.state === 'failed' ? 'Fix' : undefined} onPress={() => router.push('/backup')} />
        <Sep />
        <ListRow icon="bell" title="Reminders" sub={remOn == null ? '' : remOn ? `${remOn} on` : 'Off'} onPress={() => router.push('/reminders')} />
        <Sep />
        <ListRow icon="user" title="Profile and targets" sub="Height, weight, kcal, protein" onPress={() => router.push('/profile')} />
        <Sep />
        <ListRow icon="shield" title="Rules and modes" sub="How the coach decides" onPress={() => router.push('/rules')} />
        <Sep />
        <ListRow icon="trophy" title="2-week goals" sub="What to aim for this cycle" onPress={() => router.push('/goals')} />
      </Card>
      <T k="small" color={C.muted} style={{ textAlign: 'center' }}>
        Recomp90 · on this phone only, no account, no server. Not medical advice.
      </T>
    </Screen>
  );
}
