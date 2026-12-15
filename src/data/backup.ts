import type { SQLiteDatabase } from 'expo-sqlite';
import { SCHEMA_VERSION } from './schema';

/** One-file JSON export / import of every table (PRD 10.4, design doc backups). */

const TABLES = ['kv', 'sessions', 'set_logs', 'runs', 'check_ins', 'measurements', 'water_events', 'decisions', 'param_versions', 'overrides', 'meal_logs', 'day_nutrition', 'goal_cycles'] as const;

export interface Backup {
  app: 'recomp90';
  schemaVersion: number;
  exportedAt: string;
  tables: Record<string, Record<string, unknown>[]>;
}

export async function exportAll(db: SQLiteDatabase): Promise<Backup> {
  const tables: Backup['tables'] = {};
  for (const t of TABLES) tables[t] = await db.getAllAsync<Record<string, unknown>>(`SELECT * FROM ${t}`);
  return { app: 'recomp90', schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(), tables };
}

export function validateBackup(x: unknown): x is Backup {
  if (!x || typeof x !== 'object') return false;
  const b = x as Partial<Backup>;
  return b.app === 'recomp90' && typeof b.schemaVersion === 'number' && !!b.tables && typeof b.tables === 'object';
}

/** Replace all data with the backup's contents, in one transaction. */
export async function importAll(db: SQLiteDatabase, b: Backup): Promise<void> {
  if (b.schemaVersion > SCHEMA_VERSION) throw new Error('Backup is from a newer app version.');
  await db.withTransactionAsync(async () => {
    for (const t of [...TABLES].reverse()) await db.runAsync(`DELETE FROM ${t}`);
    for (const t of TABLES) {
      for (const row of b.tables[t] ?? []) {
        const cols = Object.keys(row);
        if (!cols.length) continue;
        if (!cols.every((c) => /^[a-z_]+$/.test(c))) throw new Error(`Bad column in backup: ${t}`);
        await db.runAsync(
          `INSERT INTO ${t} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
          ...cols.map((c) => row[c] as string | number | null),
        );
      }
    }
  });
}
