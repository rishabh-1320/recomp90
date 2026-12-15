import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { importAll, RESTORE_PARTS, summarize, type Backup, type BackupSummary } from '@/data/backup';
import { formatBytes } from '@/data/backupPlan';
import { getFlag } from '@/data/repo';
import { chooseBackupFolder, folderBackups, logRestore, pickBackupFile, readBackup, safetySnapshot, snapshotFile, syncTaskRegistration, type FolderFile } from '@/integrations/autobackup';
import { useEngine } from '@/state/engine';
import { Btn, Card, ProgressBar, Row, Screen, T } from '@/ui/kit';
import { dayMonth, whenLabel } from '@/ui/format';
import { C, F, S } from '@/ui/theme';

type Step =
  | { k: 'pick' }
  | { k: 'checking'; name: string }
  | { k: 'bad'; name: string; reason: string }
  | { k: 'preview'; name: string; backup: Backup; sum: BackupSummary }
  | { k: 'restoring'; part: number }
  | { k: 'done'; sum: BackupSummary };

export default function RestoreScreen() {
  const db = useSQLiteContext();
  const { refresh } = useEngine();
  const params = useLocalSearchParams<{ uri?: string; name?: string; fresh?: string }>();
  const [step, setStep] = useState<Step>({ k: 'pick' });
  const [files, setFiles] = useState<FolderFile[]>([]);
  const [dir, setDir] = useState<string | null>(null);
  const [hasSnapshot, setHasSnapshot] = useState(false);
  const [needs, setNeeds] = useState<{ folder: boolean; health: boolean }>({ folder: false, health: false });

  const loadFolder = useCallback(async () => {
    const d = await getFlag(db, 'backupDir');
    setDir(d);
    setFiles(folderBackups(d));
    setHasSnapshot(!!snapshotFile());
  }, [db]);

  const check = useCallback(async (uri: string, name: string) => {
    setStep({ k: 'checking', name });
    try {
      const r = await readBackup(uri);
      if (!r.ok) setStep({ k: 'bad', name, reason: r.reason });
      else setStep({ k: 'preview', name, backup: r.backup, sum: summarize(r.backup) });
    } catch (e) {
      setStep({ k: 'bad', name, reason: `Could not open the file (${e instanceof Error ? e.message : String(e)}).` });
    }
  }, []);

  useEffect(() => {
    (async () => {
      await loadFolder();
      if (params.uri) await check(params.uri, params.name ?? 'Backup file');
    })();
  }, [loadFolder, check, params.uri, params.name]);

  const pickFolder = async () => {
    if (await chooseBackupFolder(db)) await loadFolder();
  };

  const pickFile = async () => {
    try {
      const f = await pickBackupFile();
      if (f) await check(f.uri, f.name);
    } catch (e) {
      Alert.alert('Could not open file', e instanceof Error ? e.message : String(e));
    }
  };

  const restore = async (s: Extract<Step, { k: 'preview' }>) => {
    setStep({ k: 'restoring', part: 0 });
    try {
      await safetySnapshot(db);
      await importAll(db, s.backup, (i) => setStep({ k: 'restoring', part: i }));
      await logRestore(db, s.backup, s.name);
      await syncTaskRegistration(db);
      await refresh();
      setNeeds({ folder: !(await getFlag(db, 'backupDir')), health: !(await getFlag(db, 'healthConnect')) });
      setStep({ k: 'done', sum: s.sum });
    } catch (e) {
      setStep({ k: 'bad', name: s.name, reason: `Restore stopped. Nothing was changed. (${e instanceof Error ? e.message : String(e)})` });
    }
  };

  if (step.k === 'checking') {
    return (
      <Screen edges={['bottom']}>
        <T k="h2">Checking file…</T>
        <T k="muted">{step.name}</T>
      </Screen>
    );
  }

  if (step.k === 'bad') {
    return (
      <Screen edges={['bottom']} footer={<Btn title="Pick another file" onPress={() => setStep({ k: 'pick' })} />}>
        <Card accent={C.red}>
          <T k="h3" color={C.red}>Can&apos;t use this file</T>
          <T>{step.reason}</T>
          <T k="muted">{step.name}</T>
        </Card>
      </Screen>
    );
  }

  if (step.k === 'preview') {
    const s = step.sum;
    const rows: [string, string][] = [
      ['Days logged', String(s.days)],
      ['Workouts', String(s.workouts)],
      ['Runs', String(s.runs)],
      ['Meals', String(s.meals)],
      ['Weigh-ins', String(s.weighIns)],
      ['Plan and settings history', `${s.settingsVersions} version${s.settingsVersions === 1 ? '' : 's'}`],
    ];
    return (
      <Screen edges={['bottom']} footer={<Btn title="Restore" onPress={() => restore(step)} />}>
        <T k="label">Backup from {whenLabel(s.exportedAt)}</T>
        <Card accent={C.accent}>
          <T k="h3" color={C.accent}>Looks good</T>
          {s.firstDay && s.lastDay ? <T k="muted">Covers {dayMonth(s.firstDay)} to {dayMonth(s.lastDay)}.</T> : <T k="muted">This backup has no logs yet.</T>}
          {rows.map(([a, b]) => (
            <Row key={a} style={{ justifyContent: 'space-between' }}>
              <T>{a}</T>
              <T style={{ fontFamily: F.head }}>{b}</T>
            </Row>
          ))}
          <T k="muted">Photos are not in the backup. They stay in your phone&apos;s gallery.</T>
        </Card>
        <Card accent={C.yellow}>
          <T k="h3">This replaces everything on this phone</T>
          <T k="muted">A copy of what is on this phone now is saved first, so you can undo.</T>
        </Card>
        <Btn kind="ghost" title="Pick another file" onPress={() => setStep({ k: 'pick' })} />
      </Screen>
    );
  }

  if (step.k === 'restoring') {
    return (
      <Screen edges={['bottom']}>
        <T k="h2">Restoring…</T>
        <T k="muted">Keep the app open. This takes a few seconds.</T>
        <ProgressBar progress={(step.part + 1) / RESTORE_PARTS.length} />
        {RESTORE_PARTS.map((p, i) => (
          <Row key={p.label}>
            <T style={{ width: 24 }} color={i < step.part ? C.accent : i === step.part ? C.text : C.dim}>
              {i < step.part ? '✓' : i === step.part ? '●' : '○'}
            </T>
            <T color={i <= step.part ? C.text : C.dim}>{p.label}</T>
          </Row>
        ))}
      </Screen>
    );
  }

  if (step.k === 'done') {
    return (
      <Screen edges={['bottom']} footer={<Btn title="Go to Today" onPress={() => router.replace('/')} />}>
        <T k="h1">Welcome back</T>
        <T>
          {step.sum.days} days of logs restored: {step.sum.workouts} workouts, {step.sum.meals} meals, {step.sum.weighIns} weigh-ins.
        </T>
        {needs.folder || needs.health ? (
          <Card>
            <T k="label">Two things to set again on this phone</T>
            {needs.folder ? <Btn kind="secondary" title="Turn on nightly backup" onPress={() => router.push('/backup')} /> : null}
            {needs.health ? <Btn kind="secondary" title="Reconnect Health Connect" onPress={() => router.push('/connections')} /> : null}
          </Card>
        ) : null}
      </Screen>
    );
  }

  // Pick.
  return (
    <Screen edges={['bottom']}>
      <T k="h1">Restore a backup</T>
      <T k="muted">Pick a Recomp90 backup file. You&apos;ll see what&apos;s in it before anything changes.</T>

      {dir ? (
        <Card>
          <T k="label">In your backup folder</T>
          {files.length === 0 ? <T k="muted">No backup files found there.</T> : null}
          {files.slice(0, 12).map((f) => (
            <Pressable key={f.uri} accessibilityRole="button" onPress={() => check(f.uri, f.name)} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1, paddingVertical: S.sm, borderTopWidth: 1, borderTopColor: C.border })}>
              <Row style={{ justifyContent: 'space-between' }}>
                <View style={{ flex: 1 }}>
                  <T>{f.modified ? whenLabel(new Date(f.modified).toISOString()) : f.name}</T>
                  <T k="muted">
                    {f.weekly ? 'Weekly copy' : 'Backup'}
                    {f.size ? ` · ${formatBytes(f.size)}` : ''}
                  </T>
                </View>
                <T color={C.muted}>›</T>
              </Row>
            </Pressable>
          ))}
        </Card>
      ) : (
        <Card>
          <T k="label">Backup folder</T>
          <T k="muted">On a new phone? Pick the folder that has your Recomp90 backups, for example Downloads › Recomp90.</T>
          <Btn kind="secondary" title="Pick backup folder" onPress={pickFolder} />
        </Card>
      )}

      <Btn kind="secondary" title="Choose a file (Drive, Downloads, WhatsApp…)" onPress={pickFile} />

      {hasSnapshot ? (
        <Card>
          <T k="label">Undo last restore</T>
          <T k="muted">Go back to the data that was on this phone before the last restore.</T>
          <Btn kind="ghost" title="Use the copy from before restore" onPress={() => {
            const f = snapshotFile();
            if (f) check(f.uri, 'Before last restore');
          }} />
        </Card>
      ) : null}
    </Screen>
  );
}
