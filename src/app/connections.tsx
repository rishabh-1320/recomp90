import { useCallback, useState } from 'react';
import { Alert, Platform } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { getFlag, setFlag, setKv } from '@/data/repo';
import { applyReminders, DEFAULT_REMINDERS, loadReminders, type Reminder } from '@/integrations/reminders';
import { backupAgeDays, backupNow, chooseBackupFolder } from '@/integrations/autobackup';
import { connectHealth, healthStatus, openHealthSettings, syncHealth, type HcStatus } from '@/integrations/health';
import { useEngine } from '@/state/engine';
import { toLocalISO } from '@/engine';
import { dayMonth } from '@/ui/format';
import { Btn, Card, Chip, Row, Screen, Stepper, T } from '@/ui/kit';
import { C } from '@/ui/theme';

const pad = (n: number) => String(n).padStart(2, '0');

function syncLabel(iso: string): string {
  const d = new Date(iso);
  return `${dayMonth(toLocalISO(d))}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function ConnectionsScreen() {
  const db = useSQLiteContext();
  const { refresh } = useEngine();
  const [reminders, setReminders] = useState<Reminder[]>(DEFAULT_REMINDERS);
  const [editing, setEditing] = useState<string | null>(null);
  const [backupDir, setBackupDir] = useState<string | null>(null);
  const [age, setAge] = useState<number | null>(null);
  const [hc, setHc] = useState<HcStatus>('unsupported');
  const [hcOn, setHcOn] = useState(false);
  const [lastSync, setLastSync] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [remOn, setRemOn] = useState(false);

  const load = useCallback(async () => {
    setReminders(await loadReminders(db));
    setRemOn(!!(await getFlag(db, 'remindersOn')));
    setBackupDir(await getFlag(db, 'backupDir'));
    setAge(await backupAgeDays(db));
    setHc(await healthStatus());
    setHcOn(!!(await getFlag(db, 'healthConnect')));
    setLastSync(await getFlag(db, 'healthLastSync'));
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const saveReminders = async (next: Reminder[], on = remOn) => {
    setReminders(next);
    await setKv(db, 'reminders', next);
    if (!on) return;
    const res = await applyReminders(next);
    if (!res.ok && res.reason) Alert.alert('Reminders', res.reason);
  };

  const setMaster = async (on: boolean) => {
    if (on) {
      const res = await applyReminders(reminders);
      if (!res.ok) {
        if (res.reason) Alert.alert('Reminders', res.reason);
        return;
      }
    } else {
      await applyReminders(reminders.map((r) => ({ ...r, enabled: false })));
    }
    await setFlag(db, 'remindersOn', on ? '1' : null);
    setRemOn(on);
  };

  const patch = (id: string, p: Partial<Reminder>) => saveReminders(reminders.map((r) => (r.id === id ? { ...r, ...p } : r)));

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      Alert.alert('Something went wrong', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      await load();
    }
  };

  return (
    <Screen edges={['bottom']}>
      <Card>
        <T k="label">Reminders</T>
        <Row style={{ justifyContent: 'space-between' }}>
          <T k="small">{remOn ? 'Reminders are on.' : 'Reminders are off.'}</T>
          <Btn small kind={remOn ? 'ghost' : 'primary'} title={remOn ? 'Turn all off' : 'Turn on reminders'} onPress={() => setMaster(!remOn)} />
        </Row>
        <T k="muted">Daily nudges from your plan. Tick the ones you want. Tap a time to change it.</T>
        {reminders.map((r) => (
          <Row key={r.id} style={{ alignItems: 'center', justifyContent: 'space-between', opacity: remOn ? 1 : 0.6 }}>
            <Chip label={r.enabled ? '✓' : '–'} selected={r.enabled} onPress={() => patch(r.id, { enabled: !r.enabled })} />
            <T style={{ flex: 1 }} numberOfLines={1}>
              {r.title}
              {r.weekday != null ? ' · Mondays' : ''}
            </T>
            <Btn small kind="ghost" title={`${pad(r.hour)}:${pad(r.minute)}`} onPress={() => setEditing(editing === r.id ? null : r.id)} />
          </Row>
        ))}
        {editing ? (
          (() => {
            const r = reminders.find((x) => x.id === editing)!;
            return (
              <Card style={{ backgroundColor: C.cardAlt }}>
                <T k="small">{r.title}</T>
                <Row>
                  <Stepper value={r.hour} step={1} onChange={(v) => patch(r.id, { hour: ((Math.round(v) % 24) + 24) % 24 })} unit="h" />
                  <Stepper value={r.minute} step={5} onChange={(v) => patch(r.id, { minute: ((Math.round(v) % 60) + 60) % 60 })} unit="m" />
                </Row>
              </Card>
            );
          })()
        ) : null}
        <Btn small kind="ghost" title="Reset to plan times" onPress={() => saveReminders(DEFAULT_REMINDERS)} />
      </Card>

      <Card>
        <T k="label">Weekly auto-backup</T>
        <T k="muted">
          {Platform.OS === 'web'
            ? 'Auto-backup works on the phone only.'
            : backupDir
              ? `Backs up every 7 days when you open the app. Keeps the last 8. ${age == null ? 'No backup yet.' : `Last backup ${age} day(s) ago.`}`
              : 'Pick a folder (Downloads, or a Google Drive synced folder). A backup is written there every week.'}
        </T>
        <Row>
          <Btn small disabled={busy} kind={backupDir ? 'ghost' : 'secondary'} title={backupDir ? 'Change folder' : 'Pick backup folder'} onPress={() => run(async () => void (await chooseBackupFolder(db)))} />
          {backupDir ? <Btn small disabled={busy} kind="secondary" title="Back up now" onPress={() => run(async () => Alert.alert('Backed up', await backupNow(db)))} /> : null}
        </Row>
      </Card>

      <Card>
        <T k="label">Health Connect</T>
        {hc === 'unsupported' ? <T k="muted">Health Connect is on Android only.</T> : null}
        {hc === 'notInstalled' ? <T k="muted">Health Connect is not available on this phone. Install it from the Play Store.</T> : null}
        {hc === 'needsUpdate' ? <T k="muted">Update Health Connect from the Play Store first.</T> : null}
        {hc === 'ready' ? (
          <>
            <T k="muted">
              Reads steps, sleep, resting heart rate, scale weight and runs. What you type by hand always wins.
              {lastSync ? ` Last sync ${syncLabel(lastSync)}.` : ''}
            </T>
            <Row style={{ flexWrap: 'wrap' }}>
              <Btn
                small
                disabled={busy}
                kind={hcOn ? 'ghost' : 'secondary'}
                title={hcOn ? 'Re-check permissions' : 'Connect'}
                onPress={() =>
                  run(async () => {
                    const n = await connectHealth(db);
                    if (!n) Alert.alert('No access granted', 'Allow at least weight and sleep for the coach to use them.');
                  })
                }
              />
              {hcOn ? (
                <Btn
                  small
                  disabled={busy}
                  kind="secondary"
                  title="Sync last 30 days"
                  onPress={() =>
                    run(async () => {
                      const r = await syncHealth(db, 30);
                      await refresh();
                      Alert.alert('Synced', `${r.fields} values filled, ${r.runsImported} run(s) imported.`);
                    })
                  }
                />
              ) : null}
              <Btn small kind="ghost" title="Open Health Connect" onPress={openHealthSettings} />
            </Row>
            <T k="muted" color={C.dim}>
              {"HealthifyMe scale: in the HealthifyMe app, turn on Health Connect sharing for weight. If weight doesn't arrive, keep logging it in the check-in."}
            </T>
          </>
        ) : null}
      </Card>
    </Screen>
  );
}
