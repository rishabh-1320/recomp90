import { Platform } from 'react-native';
import type { SQLiteDatabase } from 'expo-sqlite';
import { addDays, toLocalISO, type DailyCheckIn, type ISODate, type RunType } from '@/engine';
import { getCheckIn, getFlag, saveCheckIn, saveRun, setFlag, today } from '@/data/repo';

/**
 * Health Connect sync (Android only). Reads steps, sleep, resting HR, weight
 * (e.g. from the HealthifyMe scale or a watch app) and running sessions.
 * Manual entries always win: a value typed in a check-in is never overwritten.
 */

type HC = typeof import('react-native-health-connect');

function hc(): HC | null {
  if (Platform.OS !== 'android') return null;
  // Loaded lazily so web and tests never touch the native module.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('react-native-health-connect') as HC;
}

export const HC_PERMISSIONS = [
  { accessType: 'read', recordType: 'Steps' },
  { accessType: 'read', recordType: 'SleepSession' },
  { accessType: 'read', recordType: 'RestingHeartRate' },
  { accessType: 'read', recordType: 'Weight' },
  { accessType: 'read', recordType: 'ExerciseSession' },
  { accessType: 'read', recordType: 'Distance' },
] as const;

export type HcStatus = 'unsupported' | 'notInstalled' | 'needsUpdate' | 'ready';

export async function healthStatus(): Promise<HcStatus> {
  const m = hc();
  if (!m) return 'unsupported';
  try {
    const s = await m.getSdkStatus();
    if (s === m.SdkAvailabilityStatus.SDK_AVAILABLE) return 'ready';
    if (s === m.SdkAvailabilityStatus.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) return 'needsUpdate';
    return 'notInstalled';
  } catch {
    return 'notInstalled';
  }
}

export async function connectHealth(db: SQLiteDatabase): Promise<number> {
  const m = hc();
  if (!m) throw new Error('Health Connect is Android only.');
  await m.initialize();
  const granted = await m.requestPermission(HC_PERMISSIONS.map((p) => ({ ...p })));
  await setFlag(db, 'healthConnect', granted.length > 0 ? '1' : null);
  return granted.length;
}

/** Record types this app may read right now (empty when off or not Android). */
export async function grantedTypes(): Promise<string[]> {
  const m = hc();
  if (!m) return [];
  try {
    await m.initialize();
    const g = await m.getGrantedPermissions();
    return [...new Set(g.filter((p) => 'recordType' in p && p.accessType === 'read').map((p) => (p as { recordType: string }).recordType))];
  } catch {
    return [];
  }
}

export function openHealthSettings(): void {
  hc()?.openHealthConnectSettings();
}

const RUN_TYPES = new Set([56, 57]); // RUNNING, RUNNING_TREADMILL

function dayRange(date: ISODate) {
  const start = new Date(`${date}T00:00:00`);
  const end = new Date(`${addDays(date, 1)}T00:00:00`);
  return { operator: 'between' as const, startTime: start.toISOString(), endTime: end.toISOString() };
}

function rangeOf(from: Date, to: Date) {
  return { operator: 'between' as const, startTime: from.toISOString(), endTime: to.toISOString() };
}

/** Classify an imported run. Long = 8 km+ or 50 min+; tempo can be set by hand afterwards. */
export function classifyRun(distanceKm: number, durationMin: number): RunType {
  return distanceKm >= 8 || durationMin >= 50 ? 'long' : 'easy';
}

export interface SyncResult {
  days: number;
  runsImported: number;
  fields: number;
}

/** Sync the last `days` days. Safe to call often. */
export async function syncHealth(db: SQLiteDatabase, days = 7): Promise<SyncResult> {
  const m = hc();
  if (!m) return { days: 0, runsImported: 0, fields: 0 };
  if (!(await getFlag(db, 'healthConnect'))) return { days: 0, runsImported: 0, fields: 0 };
  await m.initialize();

  let fields = 0;
  const end = today();
  for (let i = days - 1; i >= 0; i--) {
    const date = addDays(end, -i);
    const prev = (await getCheckIn(db, date)) ?? { date };
    const patch: Partial<DailyCheckIn> = {};
    const range = dayRange(date);

    try {
      const steps = await m.aggregateRecord({ recordType: 'Steps', timeRangeFilter: range });
      if (steps.COUNT_TOTAL > 0 && prev.steps == null) patch.steps = steps.COUNT_TOTAL;
    } catch {}

    try {
      // Sleep that ended this morning: window 18:00 the day before → 14:00 today.
      const from = new Date(`${addDays(date, -1)}T18:00:00`);
      const to = new Date(`${date}T14:00:00`);
      const { records } = await m.readRecords('SleepSession', { timeRangeFilter: rangeOf(from, to) });
      const ms = records.reduce((s, r) => s + (Date.parse(r.endTime) - Date.parse(r.startTime)), 0);
      if (ms > 0 && prev.sleepHours == null) patch.sleepHours = Math.round((ms / 36e5) * 4) / 4;
    } catch {}

    try {
      const { records } = await m.readRecords('RestingHeartRate', { timeRangeFilter: range });
      if (records.length && prev.restingHr == null) {
        patch.restingHr = Math.round(Math.min(...records.map((r) => r.beatsPerMinute)));
      }
    } catch {}

    try {
      const { records } = await m.readRecords('Weight', { timeRangeFilter: range, ascendingOrder: true });
      // First weigh-in of the day (the fasted morning one).
      if (records.length && prev.weightKg == null) {
        patch.weightKg = Math.round(records[0].weight.inKilograms * 10) / 10;
        patch.weightSource = 'scale';
        patch.weighTime = records[0].time;
      }
    } catch {}

    const n = Object.keys(patch).length;
    if (n) {
      fields += n;
      await saveCheckIn(db, { date, ...patch });
    }
  }

  // Runs
  let runsImported = 0;
  try {
    const from = new Date(`${addDays(end, -(days - 1))}T00:00:00`);
    const to = new Date();
    const { records } = await m.readRecords('ExerciseSession', { timeRangeFilter: rangeOf(from, to) });
    for (const r of records) {
      if (!RUN_TYPES.has(r.exerciseType)) continue;
      const id = `hc-${r.metadata?.id ?? r.startTime}`;
      const exists = await db.getFirstAsync('SELECT id FROM runs WHERE id = ?', id);
      if (exists) continue; // never overwrite RPE/pain the user added
      const durationMin = Math.round((Date.parse(r.endTime) - Date.parse(r.startTime)) / 60000);
      let km = 0;
      try {
        const agg = await m.aggregateRecord({ recordType: 'Distance', timeRangeFilter: rangeOf(new Date(r.startTime), new Date(r.endTime)) });
        km = Math.round(agg.DISTANCE.inKilometers * 100) / 100;
      } catch {}
      if (km <= 0 && durationMin < 5) continue;
      const date = toLocalISO(new Date(r.startTime));
      // Skip if the user already logged a run by hand that day.
      const manual = await db.getFirstAsync("SELECT id FROM runs WHERE date = ? AND id NOT LIKE 'hc-%'", date);
      if (manual) continue;
      await saveRun(db, { id, date, runType: classifyRun(km, durationMin), distanceKm: km, durationMin });
      runsImported++;
    }
  } catch {}

  await setFlag(db, 'healthLastSync', new Date().toISOString());
  return { days, runsImported, fields };
}
