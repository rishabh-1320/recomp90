import { useCallback, useState } from 'react';
import { Alert, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { backupLog, backupNow, backupStatus, chooseBackupFolder, exportAndShare, setFreq, type BackupStatus, type LogRow } from '@/integrations/autobackup';
import { formatBytes, nextSlot, type BackupFreq } from '@/data/backupPlan';
import { Btn, Card, Hero, ListRow, Loading, Num, Option, PageHeader, Screen, Seg, Sep, T, Title } from '@/ui/kit';
import { agoLabel, whenLabel } from '@/ui/format';
import { C } from '@/ui/theme';

const FREQ_LABEL: Record<BackupFreq, string> = { nightly: 'Auto · every night 2:00 AM', weekly: 'Auto · Mondays 2:00 AM', manual: 'Manual only' };

/** Backup: not set up / healthy / failed. One JSON file with all logs, plan and settings. */
export default function BackupScreen() {
  const db = useSQLiteContext();
  const [st, setSt] = useState<BackupStatus | null>(null);
  const [log, setLog] = useState<LogRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [freq, setFreqLocal] = useState<BackupFreq>('nightly');
  const [where, setWhere] = useState<'folder' | 'manual'>('folder');
  const [now, setNow] = useState(0);

  const load = useCallback(async () => {
    const s = await backupStatus(db);
    setSt(s);
    setLog(await backupLog(db, 30));
    if (s.freq !== 'manual') setFreqLocal(s.freq);
    setNow(Date.now());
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
  const backUp = () => run(async () => void (await backupNow(db, 'manual')));
  const share = () => run(() => exportAndShare(db));
  const pickAgain = () =>
    run(async () => {
      if (await chooseBackupFolder(db)) await backupNow(db, 'manual');
    });
  const androidNote = (
    <T k="small" color={C.muted}>
      Also on: Android copies app data to your Google account about once a day while charging on Wi-Fi, and restores it on a new phone with the same account.
    </T>
  );

  if (!st.supported)
    return (
      <Screen header={<PageHeader />}>
        <Title title="Backup" />
        <Hero sub="Backup works in the phone app. Open Recomp90 on your Android phone to set it up." />
        <Btn kind="secondary" title="Share a backup file" onPress={share} />
      </Screen>
    );

  // Not set up.
  if (!st.dir || (st.freq === 'manual' && st.state === 'off')) {
    const turnOn = () =>
      run(async () => {
        if (where === 'manual') {
          await setFreq(db, 'manual');
          await exportAndShare(db);
          return;
        }
        const dir = st.dir ?? (await chooseBackupFolder(db));
        if (!dir) return;
        await setFreq(db, freq);
        await backupNow(db, 'manual');
      });
    return (
      <Screen header={<PageHeader />} footer={<Btn title={where === 'manual' ? 'Export a file now' : 'Turn on backup'} disabled={busy} onPress={turnOn} />}>
        <Title title="Backup" />
        <Hero tone="warn" eyebrow="Not set up" sub="No backup yet. Data lives only on this phone." />
        <Card title="Pick where to save">
          <Option icon="folder" title="A folder on this phone" sub="Downloads/Recomp90, or a folder a sync app uploads · recommended" selected={where === 'folder'} onPress={() => setWhere('folder')} />
          <Option icon="share" title="Manual only" sub="Export a file when you want: Drive, email, WhatsApp" selected={where === 'manual'} onPress={() => setWhere('manual')} />
          <T k="small" color={C.muted}>
            {"Google Drive usually can't be picked as a folder. Use a synced folder or Share a file."}
          </T>
        </Card>
        {where === 'folder' ? (
          <Card title="How often">
            <Seg
              options={[
                { value: 'nightly', label: 'Nightly' },
                { value: 'weekly', label: 'Weekly' },
              ]}
              value={freq === 'manual' ? 'nightly' : freq}
              onChange={setFreqLocal}
            />
            <T k="small" color={C.muted}>
              If the phone was off, it runs next time you open the app. Keeps the last 8 files and 8 weekly copies.
            </T>
          </Card>
        ) : null}
        <Btn kind="ghost" title="Restore from a backup" onPress={() => router.push('/restore')} />
        {androidNote}
      </Screen>
    );
  }

  const failed = st.state === 'failed';
  const last = st.lastOk;
  const fails = (() => {
    let n = 0;
    for (const r of log.filter((x) => x.kind === 'auto' || x.kind === 'manual')) {
      if (r.ok) break;
      n++;
    }
    return n;
  })();
  const okCount = log.filter((r) => r.ok && (r.kind === 'auto' || r.kind === 'manual' || r.kind === 'export')).length;
  const badCount = log.filter((r) => !r.ok).length;

  if (failed)
    return (
      <Screen header={<PageHeader />} footer={<Btn title="Retry backup" disabled={busy} onPress={backUp} />}>
        <Title title="Backup" />
        <Hero tone="warn" eyebrow={fails > 1 ? `Last ${fails} backups failed` : 'Last backup failed'} title={st.failure ?? 'Backup failed'} sub={last ? `Last good backup: ${whenLabel(last.at)}.` : 'No good backup yet.'} />
        <Card pad={false}>
          <ListRow icon="folder" title="Pick the folder again" sub="Fixes access" onPress={pickAgain} />
          <Sep />
          <ListRow icon="share" title="Export file now" sub="Share to anywhere" onPress={share} />
          <Sep />
          <ListRow icon="list" title="Backup log" sub={`${okCount} OK · ${badCount} failed`} onPress={() => router.push('/backup-log')} />
        </Card>
        {androidNote}
      </Screen>
    );

  return (
    <Screen header={<PageHeader />}>
      <Title eyebrow={FREQ_LABEL[st.freq]} title="Backup" />
      <Hero eyebrow={st.state === 'stale' ? 'Overdue' : 'Backed up'}>
        <Num value={last?.bytes ? formatBytes(last.bytes).split(' ')[0] : '–'} unit={last?.bytes ? formatBytes(last.bytes).split(' ')[1] : ''} size={34} />
        <T k="small" color={C.soft}>
          {last ? `${whenLabel(last.at)} (${agoLabel(last.at, now)})${last.rows ? ` · ${last.rows} logs` : ''}` : 'No backup yet.'}
        </T>
        {st.freq !== 'manual' ? (
          <T k="small" color={C.muted}>
            {`Next: ${whenLabel(nextSlot(st.freq, new Date(now || 0)).toISOString())}`}
          </T>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Btn grow small title={busy ? 'Backing up…' : 'Back up now'} disabled={busy} onPress={backUp} />
          <Btn grow small kind="secondary" title="Restore" onPress={() => router.push('/restore')} />
        </View>
      </Hero>
      <Card pad={false}>
        <ListRow icon="folder" title="Location" sub={st.dirLabel ?? 'Not set'} right="Change" onPress={pickAgain} />
        <Sep />
        <ListRow icon="refresh" title="Keep" sub="Last 8 backups" chevron={false} />
        <Sep />
        <ListRow icon="calendar" title="Also weekly file" sub="One copy a week, kept 8 weeks" chevron={false} />
        <Sep />
        <ListRow icon="list" title="Backup log" sub={badCount ? `${okCount} OK · ${badCount} failed` : `${okCount} backups · all OK`} onPress={() => router.push('/backup-log')} />
      </Card>
      <Card title="How often">
        <Seg
          options={[
            { value: 'nightly', label: 'Nightly' },
            { value: 'weekly', label: 'Weekly' },
            { value: 'manual', label: 'Manual' },
          ]}
          value={st.freq}
          onChange={(f) => run(() => setFreq(db, f))}
        />
      </Card>
      <Btn kind="secondary" icon="share" title="Share a backup file" disabled={busy} onPress={share} />
      <T k="small" color={C.muted}>
        One JSON file. All logs, plan, settings. Restore on any phone.
      </T>
      {androidNote}
    </Screen>
  );
}
