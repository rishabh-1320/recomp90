import type { SQLiteDatabase } from 'expo-sqlite';
import { SCHEMA_VERSION } from './schema';

/**
 * One-file JSON backup of every table. Restorable on any phone.
 * Photos are not included (they stay in the phone's gallery).
 */

export const TABLES = ['kv', 'sessions', 'set_logs', 'runs', 'check_ins', 'measurements', 'water_events', 'decisions', 'param_versions', 'overrides', 'meal_logs', 'day_nutrition', 'goal_cycles', 'food_entries', 'recipes'] as const;

/** Restore runs in these parts so the screen can show progress. */
export const RESTORE_PARTS: { label: string; tables: (typeof TABLES)[number][] }[] = [
  { label: 'Plan and settings', tables: ['kv', 'param_versions', 'overrides', 'decisions', 'goal_cycles'] },
  { label: 'Workouts and runs', tables: ['sessions', 'set_logs', 'runs'] },
  { label: 'Food logs', tables: ['meal_logs', 'day_nutrition', 'food_entries', 'recipes', 'water_events'] },
  { label: 'Body and weight', tables: ['check_ins', 'measurements'] },
];

/** Flags that belong to this phone, not to the data. Kept as they are on restore. */
export const DEVICE_FLAGS = ['flag:backupDir', 'flag:backupFreq', 'flag:healthConnect', 'flag:healthLastSync', 'flag:remindersOn', 'flag:welcomeDone', 'flag:lastBackup'];

export interface Backup {
  app: 'recomp90';
  schemaVersion: number;
  exportedAt: string;
  tables: Record<string, Record<string, unknown>[]>;
}

export interface BackupSummary {
  exportedAt: string;
  firstDay: string | null;
  lastDay: string | null;
  days: number;
  workouts: number;
  runs: number;
  meals: number;
  weighIns: number;
  settingsVersions: number;
  rows: number;
}

export async function exportAll(db: SQLiteDatabase): Promise<Backup> {
  const tables: Backup['tables'] = {};
  for (const t of TABLES) tables[t] = await db.getAllAsync<Record<string, unknown>>(`SELECT * FROM ${t}`);
  return { app: 'recomp90', schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(), tables };
}

export function validateBackup(x: unknown): x is Backup {
  if (!x || typeof x !== 'object') return false;
  const b = x as Partial<Backup>;
  return b.app === 'recomp90' && typeof b.schemaVersion === 'number' && !!b.tables && typeof b.tables === 'object' && typeof b.exportedAt === 'string';
}

/** Parse file text into a backup, with a plain-words reason when it isn't one. */
export function parseBackup(text: string): { ok: true; backup: Backup } | { ok: false; reason: string } {
  let x: unknown;
  try {
    x = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'This file is not a backup. It could not be read as JSON.' };
  }
  if (!validateBackup(x)) return { ok: false, reason: 'This file is not a Recomp90 backup.' };
  if (x.schemaVersion > SCHEMA_VERSION) return { ok: false, reason: 'This backup is from a newer app version. Update the app first.' };
  return { ok: true, backup: x };
}

function parseData(row: Record<string, unknown>): Record<string, unknown> {
  try {
    return typeof row.data === 'string' ? (JSON.parse(row.data) as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** Counts for the restore preview and the backup log. */
export function summarize(b: Backup): BackupSummary {
  const t = (n: string) => b.tables[n] ?? [];
  const dates = new Set<string>();
  for (const n of ['sessions', 'runs', 'check_ins', 'meal_logs', 'food_entries']) for (const r of t(n)) if (typeof r.date === 'string') dates.add(r.date);
  const sorted = [...dates].sort();
  return {
    exportedAt: b.exportedAt,
    firstDay: sorted[0] ?? null,
    lastDay: sorted[sorted.length - 1] ?? null,
    days: sorted.length,
    workouts: t('sessions').filter((r) => r.status === 'completed').length,
    runs: t('runs').length,
    meals: t('meal_logs').filter((r) => r.slot !== 'extra' && r.slot !== 'addon').length,
    weighIns: t('check_ins').filter((r) => typeof parseData(r).weightKg === 'number').length,
    settingsVersions: t('param_versions').length,
    rows: Object.values(b.tables).reduce((s, rows) => s + rows.length, 0),
  };
}

/**
 * Replace all data with the backup's contents, in one transaction.
 * Phone-specific flags (backup folder, Health Connect, reminders) are kept.
 * onPart is called before each part, for the progress screen.
 */
export async function importAll(db: SQLiteDatabase, b: Backup, onPart?: (index: number) => void): Promise<void> {
  if (b.schemaVersion > SCHEMA_VERSION) throw new Error('Backup is from a newer app version.');
  const keep = await db.getAllAsync<{ key: string; value: string }>(`SELECT key, value FROM kv WHERE key IN (${DEVICE_FLAGS.map(() => '?').join(', ')})`, ...DEVICE_FLAGS);
  await db.withTransactionAsync(async () => {
    for (const t of [...TABLES].reverse()) await db.runAsync(`DELETE FROM ${t}`);
    for (let i = 0; i < RESTORE_PARTS.length; i++) {
      onPart?.(i);
      for (const t of RESTORE_PARTS[i].tables) {
        for (const row of b.tables[t] ?? []) {
          const cols = Object.keys(row);
          if (!cols.length) continue;
          if (!cols.every((c) => /^[a-z_]+$/.test(c))) throw new Error(`Bad column in backup: ${t}`);
          if (t === 'kv' && DEVICE_FLAGS.includes(String(row.key))) continue;
          await db.runAsync(
            `INSERT INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
            ...cols.map((c) => row[c] as string | number | null),
          );
        }
      }
    }
    for (const k of keep) await db.runAsync('INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)', k.key, k.value);
    await db.runAsync("INSERT OR REPLACE INTO kv (key, value) VALUES ('flag:welcomeDone', ?)", JSON.stringify('1'));
  });
}
