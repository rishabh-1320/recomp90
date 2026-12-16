import { useCallback, useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { importAll, RESTORE_PARTS, summarize, type Backup, type BackupSummary } from '@/data/backup';
import { formatBytes } from '@/data/backupPlan';
import { getFlag } from '@/data/repo';
import { chooseBackupFolder, folderBackups, logRestore, pickBackupFile, readBackup, safetySnapshot, snapshotFile, syncTaskRegistration, type FolderFile } from '@/integrations/autobackup';
import { useEngine } from '@/state/engine';
import { Btn, Card, Hero, ListRow, Meter, Num, PageHeader, Screen, Sep, T, Title } from '@/ui/kit';
import { dayMonth, whenLabel } from '@/ui/format';
import { C } from '@/ui/theme';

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
      <Screen header={<PageHeader />}>
        <Title eyebrow={step.name} title="Checking file…" />
      </Screen>
    );
  }

  if (step.k === 'bad') {
    return (
      <Screen header={<PageHeader />} footer={<Btn title="Pick another file" onPress={() => setStep({ k: 'pick' })} />}>
        <Title title="Restore" />
        <Hero tone="warn" eyebrow="Can't use this file" sub={step.reason}>
          <T k="small" color={C.muted}>
            {step.name}
          </T>
        </Hero>
      </Screen>
    );
  }

  if (step.k === 'preview') {
    const s = step.sum;
    const rows: [string, string][] = [
      ['Workouts', String(s.workouts)],
      ['Runs', String(s.runs)],
      ['Meals', String(s.meals)],
      ['Weigh-ins', String(s.weighIns)],
      ['Settings history', `${s.settingsVersions} change${s.settingsVersions === 1 ? '' : 's'}`],
      ['Photos', 'Not in backup · stay on old phone'],
    ];
    return (
      <Screen header={<PageHeader over={whenLabel(s.exportedAt)} />} footer={<Btn title="Restore" onPress={() => restore(step)} />}>
        <Title eyebrow="Looks good" title="Restore this backup?" />
        <Hero eyebrow="Days logged">
          <Num value={String(s.days)} unit={s.firstDay && s.lastDay ? `${dayMonth(s.firstDay)} – ${dayMonth(s.lastDay)}` : 'no logs yet'} size={34} />
        </Hero>
        <Card pad={false}>
          {rows.map(([a, b], i) => (
            <View key={a}>
              {i ? <Sep /> : null}
              <ListRow title={a} right={b} rightColor={a === 'Photos' ? C.muted : C.text} />
            </View>
          ))}
        </Card>
        <Card accent={C.yellow}>
          <T k="small" color={C.soft}>
            This replaces everything on this phone. A copy of what is here now is saved first, so you can undo.
          </T>
        </Card>
        <Btn kind="ghost" title="Pick another file" onPress={() => setStep({ k: 'pick' })} />
      </Screen>
    );
  }

  if (step.k === 'restoring') {
    return (
      <Screen>
        <Title eyebrow="Moving your data" title="Restoring" sub="Keep the app open. This takes a few seconds." />
        <Card>
          <Meter label="Parts" value={Math.min(step.part + 1, RESTORE_PARTS.length)} target={RESTORE_PARTS.length} unit="parts" color={C.accent} fmt={(v) => String(v)} />
        </Card>
        <Card pad={false}>
          {RESTORE_PARTS.map((p, i) => (
            <View key={p.label}>
              {i ? <Sep /> : null}
              <ListRow icon={i < step.part ? 'check' : i === step.part ? 'refresh' : 'clock'} iconColor={i < step.part ? C.accent : i === step.part ? C.text : C.muted} title={p.label} />
            </View>
          ))}
        </Card>
      </Screen>
    );
  }

  if (step.k === 'done') {
    return (
      <Screen footer={<Btn title="Go to Today" onPress={() => router.replace('/')} />}>
        <Hero eyebrow="Restored" title="Welcome back" sub={`${step.sum.days} days back: ${step.sum.workouts} workouts, ${step.sum.meals} meals, ${step.sum.weighIns} weigh-ins. Nothing lost.`} />
        {needs.folder || needs.health ? (
          <Card pad={false}>
            {needs.health ? <ListRow icon="link" title="Reconnect Health Connect" sub="Needed on a new phone" onPress={() => router.push('/devices')} /> : null}
            {needs.health && needs.folder ? <Sep /> : null}
            {needs.folder ? <ListRow icon="folder" title="Backup folder" sub="Pick again on this phone" onPress={() => router.push('/backup')} /> : null}
          </Card>
        ) : null}
      </Screen>
    );
  }

  // Pick.
  return (
    <Screen header={<PageHeader />} footer={<Btn kind="secondary" icon="folder" title="Choose a file (Drive, Downloads…)" onPress={pickFile} />}>
      <Title title="Restore" sub="Pick the newest. You'll see what's in it before anything changes." />
      {dir ? (
        <Card title="In your backup folder" pad={false}>
          {files.length === 0 ? (
            <View style={{ paddingHorizontal: 20, paddingBottom: 12 }}>
              <T k="muted">No backup files found there.</T>
            </View>
          ) : null}
          {files.slice(0, 12).map((f, i) => (
            <View key={f.uri}>
              {i ? <Sep /> : null}
              <ListRow title={f.name} sub={`${f.modified ? whenLabel(new Date(f.modified).toISOString()) : f.weekly ? 'Weekly copy' : 'Backup'}${f.size ? ` · ${formatBytes(f.size)}` : ''}`} onPress={() => check(f.uri, f.name)} />
            </View>
          ))}
        </Card>
      ) : (
        <Card title="Backup folder">
          <T k="small" color={C.muted}>
            On a new phone? Pick the folder with your Recomp90 backups, for example Downloads › Recomp90.
          </T>
          <Btn kind="secondary" title="Pick backup folder" onPress={pickFolder} />
        </Card>
      )}
      {hasSnapshot ? (
        <Card pad={false}>
          <ListRow
            icon="refresh"
            title="Undo last restore"
            sub="Go back to the data from before the last restore"
            onPress={() => {
              const f = snapshotFile();
              if (f) check(f.uri, 'Before last restore');
            }}
          />
        </Card>
      ) : null}
    </Screen>
  );
}
