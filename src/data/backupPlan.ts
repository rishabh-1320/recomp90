/** Pure backup scheduling and naming rules (tested). */

export type BackupFreq = 'nightly' | 'weekly' | 'manual';
export const KEEP = 8;
export const KEEP_WEEKLY = 8;
export const NIGHT_HOUR = 2;

const pad = (n: number) => String(n).padStart(2, '0');

/** The most recent scheduled moment at or before `now`. */
export function lastSlot(freq: Exclude<BackupFreq, 'manual'>, now: Date): Date {
  const d = new Date(now);
  d.setHours(NIGHT_HOUR, 0, 0, 0);
  if (d > now) d.setDate(d.getDate() - 1);
  if (freq === 'weekly') {
    // Sunday night (Monday 2 AM).
    while (d.getDay() !== 1) d.setDate(d.getDate() - 1);
  }
  return d;
}

/** True when no good backup exists since the last scheduled slot. */
export function isDue(freq: BackupFreq, lastOkAt: string | null, now: Date): boolean {
  if (freq === 'manual') return false;
  if (!lastOkAt) return true;
  return new Date(lastOkAt) < lastSlot(freq, now);
}

/** Next scheduled moment after `now`, for "Next backup tonight at 2:00 AM". */
export function nextSlot(freq: Exclude<BackupFreq, 'manual'>, now: Date): Date {
  const d = lastSlot(freq, now);
  d.setDate(d.getDate() + (freq === 'weekly' ? 7 : 1));
  return d;
}

/** Days before a backup counts as overdue. */
export function staleAfterDays(freq: BackupFreq): number {
  return freq === 'weekly' ? 9 : freq === 'nightly' ? 2 : 14;
}

export function backupName(now: Date, weekly = false): string {
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return weekly ? `recomp90-weekly-${date}.json` : `recomp90-${date}-${pad(now.getHours())}${pad(now.getMinutes())}.json`;
}

export const DAILY_RE = /^recomp90-\d{4}-\d{2}-\d{2}-\d{4}( \(\d+\))?\.json$/;
export const WEEKLY_RE = /^recomp90-weekly-\d{4}-\d{2}-\d{2}( \(\d+\))?\.json$/;

/** Names to delete: everything past the newest `keep` of each kind. */
export function toPrune(names: string[]): string[] {
  const daily = names.filter((n) => DAILY_RE.test(n)).sort().reverse();
  const weekly = names.filter((n) => WEEKLY_RE.test(n)).sort().reverse();
  return [...daily.slice(KEEP), ...weekly.slice(KEEP_WEEKLY)];
}

/** Write a weekly copy when none exists from the last 7 days. */
export function needsWeekly(names: string[], now: Date): boolean {
  const cutoff = new Date(now);
  cutoff.setDate(cutoff.getDate() - 7);
  const c = `recomp90-weekly-${cutoff.getFullYear()}-${pad(cutoff.getMonth() + 1)}-${pad(cutoff.getDate())}`;
  return !names.some((n) => WEEKLY_RE.test(n) && n > c);
}

/** Plain-words reason for a failed backup. */
export function friendlyError(e: unknown): string {
  const m = (e instanceof Error ? e.message : String(e)).toLowerCase();
  if (/permission|securityexception|denied|not granted|revoked/.test(m)) return 'Folder access was removed. Pick the folder again.';
  if (/no space|enospc|full/.test(m)) return 'Phone storage is full.';
  if (/not exist|not found|no such|enoent/.test(m)) return 'The backup folder was moved or deleted. Pick the folder again.';
  if (/pick.*folder/.test(m)) return 'No backup folder is set.';
  return `Could not write the backup file (${e instanceof Error ? e.message : String(e)}).`;
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
