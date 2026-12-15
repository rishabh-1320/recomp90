import { Platform } from 'react-native';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Directory, File } from 'expo-file-system';
import { exportAll } from '@/data/backup';
import { getFlag, setFlag, today } from '@/data/repo';
import { diffDays } from '@/engine';

/**
 * Weekly automatic backup to a folder the user picks (Downloads, a synced Drive folder…).
 * Keeps the newest 8 files. Android Auto Backup covers the database separately.
 */

export const KEEP = 8;

export async function chooseBackupFolder(db: SQLiteDatabase): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  const dir = await Directory.pickDirectoryAsync();
  await setFlag(db, 'backupDir', dir.uri);
  return dir.uri;
}

export async function backupNow(db: SQLiteDatabase): Promise<string> {
  const uri = await getFlag(db, 'backupDir');
  if (!uri) throw new Error('Pick a backup folder first.');
  const dir = new Directory(uri);
  const data = JSON.stringify(await exportAll(db));
  const name = `recomp90-${today()}-${Date.now().toString(36)}.json`;
  const file: File = dir.createFile(name, 'application/json');
  file.write(data);
  // Prune: keep the newest KEEP backups.
  const backups = dir
    .list()
    .filter((x): x is File => x instanceof File && /^recomp90-.*\.json$/.test(x.name))
    .sort((a, b) => b.name.localeCompare(a.name));
  for (const old of backups.slice(KEEP)) old.delete();
  await setFlag(db, 'lastBackup', today());
  return name;
}

/** Run on app open: back up if the last one is 7+ days old. Never throws. */
export async function maybeAutoBackup(db: SQLiteDatabase): Promise<void> {
  try {
    if (Platform.OS === 'web') return;
    if (!(await getFlag(db, 'backupDir'))) return;
    const last = await getFlag(db, 'lastBackup');
    if (last && diffDays(today(), last) < 7) return;
    await backupNow(db);
  } catch {
    // Folder permission revoked or storage full: the stale-backup banner will show.
  }
}

export async function backupAgeDays(db: SQLiteDatabase): Promise<number | null> {
  const last = await getFlag(db, 'lastBackup');
  return last ? diffDays(today(), last) : null;
}
