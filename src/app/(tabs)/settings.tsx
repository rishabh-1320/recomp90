import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { addDays, defaultProfile, dietBreakDue, dislikedExercises, getExercise, LIGHT_LAYOUT, lowAdherence, DIET_MODE_LABEL, type DietMode, type Profile, type TunableParams } from '@/engine';
import { addWaterEvent, getParams, getParamsVersion, getProfile, listParamVersions, recentDecisions, saveParams, saveProfile, today } from '@/data/repo';
import { exportAll, importAll, validateBackup } from '@/data/backup';
import { useEngine } from '@/state/engine';
import { Btn, Card, Chip, Loading, Pill, Row, Screen, Stepper, T } from '@/ui/kit';
import { dayMonth } from '@/ui/format';
import { C } from '@/ui/theme';

export default function SettingsScreen() {
  const db = useSQLiteContext();
  const { refresh, input } = useEngine();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [params, setParams] = useState<TunableParams | null>(null);
  const [versions, setVersions] = useState<{ version: number; created_at: string; reason: string }[]>([]);
  const [log, setLog] = useState<{ date: string; rule_id: string; explanation: string }[]>([]);

  const load = useCallback(async () => {
    setProfile(await getProfile(db));
    setParams(await getParams(db));
    setVersions(await listParamVersions(db));
    setLog(await recentDecisions(db, 20));
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!profile || !params) return <Loading />;

  const updateProfile = async (p: Partial<Profile>) => {
    const next = { ...profile, ...p };
    setProfile(next);
    await saveProfile(db, next);
    await refresh();
  };

  const updateParams = async (p: Partial<TunableParams>, reason: string) => {
    const next = await saveParams(db, { ...params, ...p }, reason);
    setParams(next);
    setVersions(await listParamVersions(db));
    await refresh();
  };

  const doExport = async () => {
    try {
      const data = await exportAll(db);
      const file = new File(Paths.cache, `recomp90-backup-${today()}.json`);
      if (file.exists) file.delete();
      file.create();
      file.write(JSON.stringify(data));
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Save Recomp90 backup' });
      else Alert.alert('Backup written', file.uri);
    } catch (e) {
      Alert.alert('Export failed', e instanceof Error ? e.message : String(e));
    }
  };

  const doImport = async () => {
    const res = await DocumentPicker.getDocumentAsync({ type: 'application/json', copyToCacheDirectory: true });
    if (res.canceled || !res.assets?.[0]) return;
    try {
      const parsed = JSON.parse(await new File(res.assets[0].uri).text());
      if (!validateBackup(parsed)) throw new Error('Not a Recomp90 backup file.');
      Alert.alert('Replace all data?', `This replaces everything on this phone with the backup from ${dayMonth(parsed.exportedAt.slice(0, 10))}.`, [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Replace',
          style: 'destructive',
          onPress: async () => {
            await importAll(db, parsed);
            await load();
            await refresh();
            Alert.alert('Restored', 'Backup imported.');
          },
        },
      ]);
    } catch (e) {
      Alert.alert('Import failed', e instanceof Error ? e.message : String(e));
    }
  };

  const rollback = async (version: number) => {
    const old = await getParamsVersion(db, version);
    if (!old) return;
    await updateParams(old, `rollback to v${version}`);
  };

  const disliked = input ? dislikedExercises(input.sessions, input.today).filter((d) => !profile.exerciseSwaps?.[d.exerciseId]) : [];
  const swaps = Object.entries(profile.exerciseSwaps ?? {}).filter(([, v]) => !v.until || v.until >= today());
  const isLight = JSON.stringify(profile.weekLayout) === JSON.stringify(LIGHT_LAYOUT);
  const suggestLight = !!input && !isLight && lowAdherence(input);
  const onBreak = !!profile.maintenanceUntil && profile.maintenanceUntil >= today();
  const breakDue = !!input && dietBreakDue(input);

  return (
    <Screen>
      <T k="h1">Coach & settings</T>

      <Row style={{ flexWrap: 'wrap' }}>
        <Btn small kind="secondary" title="Reminders, backup & Health" onPress={() => router.push('/connections')} />
        <Btn small kind="secondary" title="Goals" onPress={() => router.push('/goals')} />
        <Btn small kind="secondary" title="Measurements" onPress={() => router.push('/measure')} />
      </Row>

      {disliked.map((d) => (
        <Card key={d.exerciseId} accent={C.yellow}>
          <T k="h3">You keep swapping {getExercise(d.exerciseId).name}</T>
          <T k="muted">
            Swapped {d.count} times in 8 weeks, usually to {getExercise(d.mostUsedSwap).name}.
          </T>
          <Btn small kind="secondary" title={`Always use ${getExercise(d.mostUsedSwap).name}`} onPress={() => updateProfile({ exerciseSwaps: { ...(profile.exerciseSwaps ?? {}), [d.exerciseId]: { exerciseId: d.mostUsedSwap } } })} />
        </Card>
      ))}

      {swaps.length ? (
        <Card>
          <T k="label">Exercise swaps in effect</T>
          {swaps.map(([from, v]) => (
            <Row key={from} style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <T k="small" style={{ flex: 1 }}>
                {getExercise(from).name} → {getExercise(v.exerciseId).name}
                {v.until ? ` (until ${dayMonth(v.until)})` : ' (permanent)'}
              </T>
              <Btn small kind="ghost" title="Undo" onPress={() => {
                const next = { ...(profile.exerciseSwaps ?? {}) };
                delete next[from];
                updateProfile({ exerciseSwaps: next });
              }} />
            </Row>
          ))}
        </Card>
      ) : null}

      <Card accent={suggestLight ? C.yellow : undefined}>
        <T k="label">Week shape</T>
        {suggestLight ? <T>{"You've done under two-thirds of gym sessions for 3 weeks. A lighter shape you can keep beats a full plan you miss."}</T> : null}
        <T k="muted">{isLight ? 'Lighter: 2 gym days + 2 runs.' : 'Standard: the full PRD week.'}</T>
        <Btn
          small
          kind={suggestLight ? 'primary' : 'secondary'}
          title={isLight ? 'Back to the full week' : 'Switch to lighter week'}
          onPress={() => updateProfile({ weekLayout: isLight ? defaultProfile(profile.programStart).weekLayout : LIGHT_LAYOUT })}
        />
      </Card>

      <Card accent={breakDue ? C.yellow : undefined}>
        <T k="label">Diet break</T>
        <T k="muted">
          {onBreak
            ? `Eating at maintenance until ${dayMonth(profile.maintenanceUntil!)}. Training stays the same.`
            : breakDue
              ? '12+ weeks in a deficit. Two weeks at maintenance restores energy and training quality.'
              : 'Two weeks at maintenance after long dieting stretches. Optional any time.'}
        </T>
        {onBreak ? (
          <Btn small kind="ghost" title="End diet break now" onPress={() => updateProfile({ maintenanceUntil: addDays(today(), -1) })} />
        ) : (
          <Btn small kind={breakDue ? 'primary' : 'secondary'} title="Start 2-week diet break" onPress={() => updateProfile({ maintenanceUntil: addDays(today(), 13) })} />
        )}
      </Card>

      <Card>
        <T k="label">Profile</T>
        <T k="small">Start weight</T>
        <Stepper value={profile.startWeightKg} step={0.5} onChange={(v) => updateProfile({ startWeightKg: v })} unit="kg" />
        <T k="small">Height</T>
        <Stepper value={profile.heightCm} step={1} onChange={(v) => updateProfile({ heightCm: v })} unit="cm" />
        <T k="small">Birth year</T>
        <Stepper value={profile.birthYear} step={1} onChange={(v) => updateProfile({ birthYear: Math.round(v) })} />
        <T k="small">Protein target</T>
        <Stepper value={profile.proteinTargetG} step={5} onChange={(v) => updateProfile({ proteinTargetG: v })} unit="g/day" />
        <T k="small">Target loss rate (% body weight / week)</T>
        <Stepper value={Math.round(profile.lossRatePerWeek * 1000) / 10} step={0.1} min={0} onChange={(v) => updateProfile({ lossRatePerWeek: Math.min(1, v) / 100 })} unit="%" />
        <T k="muted">Program started {dayMonth(profile.programStart)}. Week 1 is the assessment week.</T>
        <Btn
          small
          kind="danger"
          title="Restart program from today"
          onPress={() =>
            Alert.alert('Restart program?', 'Week 1 assessment starts again today. Your logs are kept.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Restart', style: 'destructive', onPress: () => updateProfile({ programStart: today() }) },
            ])
          }
        />
      </Card>

      <Card>
        <T k="label">Default diet mode</T>
        <Row style={{ flexWrap: 'wrap' }}>
          {(Object.keys(DIET_MODE_LABEL) as DietMode[]).map((m) => (
            <Chip key={m} label={DIET_MODE_LABEL[m]} selected={(profile.dietMode ?? 'eggetarian') === m} onPress={() => updateProfile({ dietMode: m })} />
          ))}
        </Row>
        <Chip label="Week 1 protein ramp (120 g)" selected={!!profile.week1ProteinRamp} onPress={() => updateProfile({ week1ProteinRamp: !profile.week1ProteinRamp })} />
      </Card>

      <Card>
        <T k="label">Logging mode</T>
        <Row>
          {(['full', 'standard', 'minimum'] as const).map((m) => (
            <Chip key={m} label={m[0].toUpperCase() + m.slice(1)} selected={profile.loggingMode === m} onPress={() => updateProfile({ loggingMode: m })} />
          ))}
        </Row>
        <T k="muted">Minimum: weight, sets and runs only. Changes get smaller and slower.</T>
      </Card>

      <Card>
        <T k="label">Engine settings (versioned)</T>
        <T k="small">RIR correction (added to every logged RIR)</T>
        <Stepper value={params.rirBias} step={0.5} min={-2} onChange={(v) => updateParams({ rirBias: v }, 'user: RIR correction')} />
        <T k="small">Lifting minutes per session</T>
        <Stepper value={params.sessionBudgetMin} step={1} min={20} onChange={(v) => updateParams({ sessionBudgetMin: v }, 'user: session budget')} unit="min" />
        <T k="small">Accumulation weeks before a deload</T>
        <Stepper value={params.blockAccumulationWeeks} step={1} min={3} onChange={(v) => updateParams({ blockAccumulationWeeks: Math.min(6, Math.round(v)) }, 'user: block length')} unit="weeks" />
        <T k="muted">Version {params.version}. The coach tunes minutes-per-set and RIR correction weekly, slowly. Roll back any time:</T>
        {versions.slice(0, 6).map((v) => (
          <Row key={v.version} style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <T k="muted" style={{ flex: 1 }} numberOfLines={2}>
              v{v.version} · {dayMonth(v.created_at.slice(0, 10))} · {v.reason}
            </T>
            {v.version !== params.version ? <Btn small kind="ghost" title="Restore" onPress={() => rollback(v.version)} /> : <Pill text="current" color={C.accent} />}
          </Row>
        ))}
      </Card>

      <Card>
        <T k="label">Water-weight events</T>
        <T k="muted">{"Starting creatine or a big diet change shifts water weight. Calories won't react to weight for 2 weeks after."}</T>
        <Row style={{ flexWrap: 'wrap' }}>
          <Btn small kind="secondary" title="Started creatine today" onPress={() => addWaterEvent(db, { date: today(), kind: 'creatineStart' }).then(refresh)} />
          <Btn small kind="secondary" title="Big carb change today" onPress={() => addWaterEvent(db, { date: today(), kind: 'carbChange' }).then(refresh)} />
        </Row>
      </Card>

      <Card>
        <T k="label">Backup</T>
        <T k="muted">Everything lives on this phone. Set a weekly auto-backup folder under Reminders, backup & Health, or export by hand.</T>
        <Row>
          <Btn style={{ flex: 1 }} kind="secondary" title="Export data (JSON)" onPress={doExport} />
          <Btn style={{ flex: 1 }} kind="secondary" title="Import backup" onPress={doImport} />
        </Row>
      </Card>

      <Card>
        <T k="label">Recent coach decisions</T>
        {log.length === 0 ? <T k="muted">None yet.</T> : null}
        {log.map((d, i) => (
          <T key={i} k="muted">
            {dayMonth(d.date)} · {d.explanation}
          </T>
        ))}
      </Card>

      <T k="muted" color={C.dim}>
        Recomp90 · on-device only, no account, no server. Not medical advice.
      </T>
    </Screen>
  );
}
