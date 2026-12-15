import { useCallback, useState } from 'react';
import { Alert, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { backupNow, backupStatus, chooseBackupFolder, exportAndShare, setFreq, type BackupStatus } from '@/integrations/autobackup';
import { formatBytes, nextSlot, type BackupFreq } from '@/data/backupPlan';
import { Btn, Card, Chip, Loading, Row, Screen, T } from '@/ui/kit';
import { agoLabel, whenLabel } from '@/ui/format';
import { C, S } from '@/ui/theme';

const FREQ_LABEL: Record<BackupFreq, string> = { nightly: 'Every night at 2:00 AM', weekly: 'Every Monday at 2:00 AM', manual: 'Only when you tap Back up now' };

function nowMs(): number {
  return Date.now();
}

export default function BackupScreen() {
  const db = useSQLiteContext();
  const [st, setSt] = useState<BackupStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [freq, setFreqLocal] = useState<Exclude<BackupFreq, 'manual'>>('nightly');
  const [now, setNow] = useState(0);

  const load = useCallback(async () => {
    const s = await backupStatus(db);
    setSt(s);
    if (s.freq !== 'manual') setFreqLocal(s.freq);
    setNow(nowMs());
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!st) return <Loading />;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      Alert.alert('Backup', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      await load();
    }
  };

  const turnOn = () =>
    run(async () => {
      const dir = st.dir ?? (await chooseBackupFolder(db));
      if (!dir) return;
      await setFreq(db, freq);
      await backupNow(db, 'manual');
    });

  const pickAgain = () =>
    run(async () => {
      if (await chooseBackupFolder(db)) await backupNow(db, 'manual');
    });

  const share = () => run(() => exportAndShare(db));

  const autoNote = (
    <Card>
      <T k="label">Also on: Android backup</T>
      <T k="muted">Android copies this app&apos;s data to your Google account about once a day, when the phone is charging on Wi-Fi. It restores by itself when you set up a new phone with the same account. The backup file below is the one you control.</T>
    </Card>
  );

  if (!st.supported) {
    return (
      <Screen edges={['bottom']}>
        <Card>
          <T k="h3">Backup works on the phone app</T>
          <T k="muted">Open Recomp90 on your Android phone to set up nightly backups.</T>
        </Card>
      </Screen>
    );
  }

  // Not set up.
  if (!st.dir || (st.freq === 'manual' && st.state === 'off')) {
    return (
      <Screen edges={['bottom']} footer={<Btn title="Turn on backup" disabled={busy} onPress={turnOn} />}>
        <T k="h1">Back up your data</T>
        <T k="muted">Everything lives on this phone. A backup is one small file with all your workouts, food, weight and settings. Restore it on any phone.</T>
        <Card>
          <T k="label">1. Where to save</T>
          <T>Pick a folder. A new file goes there every time.</T>
          <T k="muted">Best: make a folder called Recomp90 in Downloads. For a cloud copy, pick a folder that a sync app (like Google Drive&apos;s Backup or Autosync) uploads, or use Share a file below.</T>
          {st.dir ? <T k="small" color={C.accent}>Folder: {st.dirLabel}</T> : null}
        </Card>
        <Card>
          <T k="label">2. How often</T>
          <Row style={{ flexWrap: 'wrap' }}>
            <Chip label="Nightly" selected={freq === 'nightly'} onPress={() => setFreqLocal('nightly')} />
            <Chip label="Weekly" selected={freq === 'weekly'} onPress={() => setFreqLocal('weekly')} />
          </Row>
          <T k="muted">{FREQ_LABEL[freq]}. If the phone was off, it runs next time you open the app. Keeps the last 8 files and 8 weekly copies.</T>
        </Card>
        <Card>
          <T k="label">Or by hand</T>
          <T k="muted">Send a backup file to Google Drive, email or WhatsApp yourself.</T>
          <Btn kind="secondary" title="Share a backup file" disabled={busy} onPress={share} />
        </Card>
        <Btn kind="ghost" title="Restore from a backup" onPress={() => router.push('/restore')} />
        {autoNote}
      </Screen>
    );
  }

  const failed = st.state === 'failed';
  const last = st.lastOk;

  return (
    <Screen
      edges={['bottom']}
      footer={
        failed ? (
          <Btn title="Retry backup" disabled={busy} onPress={() => run(async () => void (await backupNow(db, 'manual')))} />
        ) : (
          <Btn title={busy ? 'Backing up…' : 'Back up now'} disabled={busy} onPress={() => run(async () => void (await backupNow(db, 'manual')))} />
        )
      }>
      <Card accent={failed ? C.red : st.state === 'stale' ? C.yellow : C.accent}>
        <T k="h2" color={failed ? C.red : undefined}>{failed ? 'Last backup failed' : st.state === 'stale' ? 'Backup is overdue' : 'Backups are on'}</T>
        {failed ? <T>{st.failure}</T> : null}
        {last ? (
          <T k="muted">
            {failed ? 'Last good backup: ' : 'Last backup: '}
            {whenLabel(last.at)} ({agoLabel(last.at, now)})
            {last.bytes ? ` · ${formatBytes(last.bytes)}` : ''}
            {last.rows ? ` · ${last.rows} records` : ''}
          </T>
        ) : (
          <T k="muted">No backup yet.</T>
        )}
        {!failed && st.freq !== 'manual' ? <T k="muted">Next: {whenLabel(nextSlot(st.freq, new Date(now || 0)).toISOString())}</T> : null}
      </Card>

      {failed ? (
        <Card>
          <T k="label">How to fix</T>
          <Btn kind="secondary" title="Pick the folder again" disabled={busy} onPress={pickAgain} />
          <Btn kind="secondary" title="Share a backup file now" disabled={busy} onPress={share} />
        </Card>
      ) : null}

      <Card>
        <T k="label">Saved to</T>
        <Row style={{ justifyContent: 'space-between' }}>
          <T style={{ flex: 1 }}>{st.dirLabel}</T>
          <Btn small kind="ghost" title="Change" disabled={busy} onPress={pickAgain} />
        </Row>
        <T k="muted">Keeps the last 8 files, plus one weekly copy for 8 weeks.</T>
      </Card>

      <Card>
        <T k="label">How often</T>
        <Row style={{ flexWrap: 'wrap' }}>
          {(['nightly', 'weekly', 'manual'] as const).map((f) => (
            <Chip key={f} label={f === 'nightly' ? 'Nightly' : f === 'weekly' ? 'Weekly' : 'Manual only'} selected={st.freq === f} onPress={() => run(() => setFreq(db, f))} />
          ))}
        </Row>
        <T k="muted">{FREQ_LABEL[st.freq]}. Missed backups run when you next open the app.</T>
      </Card>

      <View style={{ gap: S.sm }}>
        <Btn kind="secondary" title="Restore from a backup" onPress={() => router.push('/restore')} />
        <Btn kind="secondary" title="Share a backup file" disabled={busy} onPress={share} />
        <Btn kind="ghost" title="Backup log" onPress={() => router.push('/backup-log')} />
      </View>
      {autoNote}
    </Screen>
  );
}
