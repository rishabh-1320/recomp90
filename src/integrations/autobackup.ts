import { Platform } from 'react-native';
import * as SQLite from 'expo-sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import * as TaskManager from 'expo-task-manager';
import * as BackgroundTask from 'expo-background-task';
import * as Sharing from 'expo-sharing';
import { Directory, File, Paths } from 'expo-file-system';
import { exportAll, parseBackup, summarize, type Backup } from '@/data/backup';
import { backupName, friendlyError, isDue, needsWeekly, staleAfterDays, toPrune, DAILY_RE, WEEKLY_RE, type BackupFreq } from '@/data/backupPlan';
import { getFlag, setFlag } from '@/data/repo';
import { migrate } from '@/data/schema';

/**
 * Backups, in three layers:
 * 1. Android Auto Backup copies the app's database to the Google account (allowBackup in app.json).
 * 2. A JSON file in a folder the user picks, nightly or weekly. Runs as a background task,
 *    and again on app open if the task was skipped. Keeps the newest 8 plus 8 weekly copies.
 * 3. Back up now, and share/export a file anywhere (Drive, WhatsApp, email).
 * Every attempt is written to backup_log, with size, rows and a plain-words reason on failure.
 */

export const TASK = 'recomp90-backup';

export interface LogRow {
  id: number;
  at: string;
  kind: 'auto' | 'manual' | 'export' | 'restore' | 'snapshot';
  ok: number;
  bytes: number | null;
  rows: number | null;
  target: string | null;
  error: string | null;
}

export type BackupState = 'off' | 'ok' | 'failed' | 'stale';

export interface BackupStatus {
  state: BackupState;
  freq: BackupFreq;
  dir: string | null;
  dirLabel: string | null;
  lastOk: LogRow | null;
  lastAttempt: LogRow | null;
  /** Last auto/manual attempt failed. */
  failure: string | null;
  supported: boolean;
}

/** Readable folder name from a SAF tree URI, e.g. "Download/Recomp90". */
export function folderLabel(uri: string | null): string | null {
  if (!uri) return null;
  const dec = decodeURIComponent(uri);
  const m = dec.match(/tree\/([^/]+?):(.*?)(\/document\/.*)?$/);
  if (!m) return dec.split('/').pop() ?? dec;
  const vol = m[1] === 'primary' ? 'Phone' : m[1];
  return m[2] ? `${vol} › ${m[2].replace(/\//g, ' › ')}` : vol;
}

async function log(db: SQLiteDatabase, r: Omit<LogRow, 'id' | 'at'>): Promise<void> {
  await db.runAsync(
    'INSERT INTO backup_log (at, kind, ok, bytes, rows, target, error) VALUES (?, ?, ?, ?, ?, ?, ?)',
    new Date().toISOString(),
    r.kind,
    r.ok,
    r.bytes,
    r.rows,
    r.target,
    r.error,
  );
  // Keep the log short.
  await db.runAsync('DELETE FROM backup_log WHERE id NOT IN (SELECT id FROM backup_log ORDER BY id DESC LIMIT 60)');
}

export async function backupLog(db: SQLiteDatabase, limit = 30): Promise<LogRow[]> {
  return db.getAllAsync<LogRow>('SELECT * FROM backup_log ORDER BY id DESC LIMIT ?', limit);
}

export async function getFreq(db: SQLiteDatabase): Promise<BackupFreq> {
  return ((await getFlag(db, 'backupFreq')) as BackupFreq | null) ?? 'manual';
}

export async function backupStatus(db: SQLiteDatabase): Promise<BackupStatus> {
  const freq = await getFreq(db);
  const dir = await getFlag(db, 'backupDir');
  const lastOk = await db.getFirstAsync<LogRow>("SELECT * FROM backup_log WHERE ok = 1 AND kind IN ('auto','manual','export') ORDER BY id DESC LIMIT 1");
  const lastAttempt = await db.getFirstAsync<LogRow>("SELECT * FROM backup_log WHERE kind IN ('auto','manual') ORDER BY id DESC LIMIT 1");
  const failure = lastAttempt && !lastAttempt.ok ? lastAttempt.error : null;
  let state: BackupState = 'ok';
  if (!dir || freq === 'manual') state = lastOk ? 'ok' : 'off';
  if (failure && dir) state = 'failed';
  else if (state === 'ok' && lastOk && (Date.now() - new Date(lastOk.at).getTime()) / 864e5 > staleAfterDays(freq)) state = 'stale';
  if (!lastOk && state === 'ok') state = 'off';
  return { state, freq, dir, dirLabel: folderLabel(dir), lastOk: lastOk ?? null, lastAttempt: lastAttempt ?? null, failure, supported: Platform.OS === 'android' };
}

/** Ask the user for a folder. Returns null if they cancel. */
export async function chooseBackupFolder(db: SQLiteDatabase): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  try {
    const dir = await Directory.pickDirectoryAsync();
    await setFlag(db, 'backupDir', dir.uri);
    return dir.uri;
  } catch {
    return null;
  }
}

/** Turn scheduled backups on or off (also used after restore and on app start). */
export async function setFreq(db: SQLiteDatabase, freq: BackupFreq): Promise<void> {
  await setFlag(db, 'backupFreq', freq);
  await syncTaskRegistration(db);
}

export async function syncTaskRegistration(db: SQLiteDatabase): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const on = (await getFreq(db)) !== 'manual' && !!(await getFlag(db, 'backupDir'));
    const registered = await TaskManager.isTaskRegisteredAsync(TASK);
    if (on && !registered) await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 6 * 60 });
    if (!on && registered) await BackgroundTask.unregisterTaskAsync(TASK);
  } catch {
    // Background tasks unavailable: the on-open catch-up still runs.
  }
}

function listNames(dir: Directory): string[] {
  return dir
    .list()
    .filter((x): x is File => x instanceof File)
    .map((f) => f.name);
}

/** Write a backup file to the chosen folder. Logs the attempt. Throws a plain-words Error on failure. */
export async function backupNow(db: SQLiteDatabase, kind: 'auto' | 'manual' = 'manual'): Promise<{ name: string; bytes: number; rows: number }> {
  const uri = await getFlag(db, 'backupDir');
  try {
    if (!uri) throw new Error('Pick a backup folder first.');
    const dir = new Directory(uri);
    const data = await exportAll(db);
    const text = JSON.stringify(data);
    const rows = summarize(data).rows;
    const now = new Date();
    const name = backupName(now);
    const file = dir.createFile(name, 'application/json');
    await file.write(text);
    const names = listNames(dir);
    if (needsWeekly(names, now)) {
      const wk = dir.createFile(backupName(now, true), 'application/json');
      await wk.write(text);
    }
    const prune = new Set(toPrune(listNames(dir)));
    for (const f of dir.list()) if (f instanceof File && prune.has(f.name)) f.delete();
    await log(db, { kind, ok: 1, bytes: text.length, rows, target: name, error: null });
    await setFlag(db, 'lastBackup', now.toISOString());
    return { name, bytes: text.length, rows };
  } catch (e) {
    const reason = friendlyError(e);
    await log(db, { kind, ok: 0, bytes: null, rows: null, target: uri ? folderLabel(uri) : null, error: reason });
    throw new Error(reason);
  }
}

/** Write a file and open the share sheet (Drive, WhatsApp, email…). */
export async function exportAndShare(db: SQLiteDatabase): Promise<void> {
  const data = await exportAll(db);
  const text = JSON.stringify(data);
  const file = new File(Paths.cache, backupName(new Date()));
  if (file.exists) file.delete();
  file.create();
  await file.write(text);
  await log(db, { kind: 'export', ok: 1, bytes: text.length, rows: summarize(data).rows, target: 'Shared file', error: null });
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Save Recomp90 backup' });
  else throw new Error('Sharing is not available on this device.');
}

/** Copy of the current data, written before a restore so it can be undone. */
export async function safetySnapshot(db: SQLiteDatabase): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  const data = await exportAll(db);
  const text = JSON.stringify(data);
  const file = new File(Paths.document, 'recomp90-before-restore.json');
  if (file.exists) file.delete();
  file.create();
  await file.write(text);
  await log(db, { kind: 'snapshot', ok: 1, bytes: text.length, rows: summarize(data).rows, target: 'Before restore (on this phone)', error: null });
  return file.uri;
}

export function snapshotFile(): File | null {
  if (Platform.OS === 'web') return null;
  const f = new File(Paths.document, 'recomp90-before-restore.json');
  return f.exists ? f : null;
}

export async function logRestore(db: SQLiteDatabase, b: Backup, source: string): Promise<void> {
  await log(db, { kind: 'restore', ok: 1, bytes: null, rows: summarize(b).rows, target: source, error: null });
}

export interface FolderFile {
  name: string;
  uri: string;
  size: number | null;
  modified: number | null;
  weekly: boolean;
}

/** Backup files in the chosen folder, newest first. */
export function folderBackups(uri: string | null): FolderFile[] {
  if (!uri || Platform.OS === 'web') return [];
  try {
    return new Directory(uri)
      .list()
      .filter((x): x is File => x instanceof File && (DAILY_RE.test(x.name) || WEEKLY_RE.test(x.name)))
      .map((f) => {
        let size: number | null = null;
        let modified: number | null = null;
        try {
          const i = f.info();
          size = i.size ?? null;
          modified = i.modificationTime ?? null;
        } catch {}
        return { name: f.name, uri: f.uri, size, modified, weekly: WEEKLY_RE.test(f.name) };
      })
      .sort((a, b) => (b.modified ?? 0) - (a.modified ?? 0) || b.name.localeCompare(a.name));
  } catch {
    return [];
  }
}

/** Read and check a backup file. */
export async function readBackup(uri: string) {
  const text = await new File(uri).text();
  return parseBackup(text);
}

/** Pick any file with the system picker. */
export async function pickBackupFile(): Promise<{ uri: string; name: string } | null> {
  if (Platform.OS === 'web') return null;
  const res = await File.pickFileAsync({ mimeTypes: ['application/json', 'application/octet-stream', 'text/plain', '*/*'] });
  if (res.canceled) return null;
  return { uri: res.result.uri, name: res.result.name };
}

/** On app open: back up if a scheduled backup was missed. Never throws. */
export async function maybeAutoBackup(db: SQLiteDatabase): Promise<void> {
  try {
    if (Platform.OS === 'web') return;
    await syncTaskRegistration(db);
    if (!(await getFlag(db, 'backupDir'))) return;
    const freq = await getFreq(db);
    const last = await db.getFirstAsync<{ at: string }>("SELECT at FROM backup_log WHERE ok = 1 AND kind IN ('auto','manual') ORDER BY id DESC LIMIT 1");
    if (!isDue(freq, last?.at ?? null, new Date())) return;
    await backupNow(db, 'auto');
  } catch {
    // Logged in backup_log; the backup screen and Today banner show it.
  }
}

// Background task: Android runs it every few hours when the phone is idle. Must be defined at module top level.
// Wrapped so a native problem here can never stop the app from opening.
if (Platform.OS !== 'web') {
  try {
    TaskManager.defineTask(TASK, async () => {
      try {
        const db = await SQLite.openDatabaseAsync('recomp90.db');
        await migrate(db);
        await maybeAutoBackup(db);
        return BackgroundTask.BackgroundTaskResult.Success;
      } catch {
        return BackgroundTask.BackgroundTaskResult.Failed;
      }
    });
  } catch {
    // Scheduled backups then fall back to the on-open catch-up.
  }
}

export async function backupAgeDays(db: SQLiteDatabase): Promise<number | null> {
  const last = await db.getFirstAsync<{ at: string }>("SELECT at FROM backup_log WHERE ok = 1 AND kind IN ('auto','manual','export') ORDER BY id DESC LIMIT 1");
  if (!last) return null;
  return Math.floor((Date.now() - new Date(last.at).getTime()) / 864e5);
}
