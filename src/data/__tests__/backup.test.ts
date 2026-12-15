import { describe, expect, it } from 'vitest';
import { backupName, friendlyError, isDue, lastSlot, needsWeekly, nextSlot, toPrune } from '../backupPlan';
import { parseBackup, summarize, type Backup } from '../backup';
import { SCHEMA_VERSION } from '../schema';

const at = (s: string) => new Date(s);

describe('backup schedule', () => {
  it('nightly slot is 2 AM today after 2 AM, yesterday before', () => {
    expect(lastSlot('nightly', at('2026-12-15T10:00:00')).toString()).toBe(at('2026-12-15T02:00:00').toString());
    expect(lastSlot('nightly', at('2026-12-15T01:00:00')).toString()).toBe(at('2026-12-14T02:00:00').toString());
  });
  it('weekly slot is Monday 2 AM', () => {
    const s = lastSlot('weekly', at('2026-12-17T10:00:00')); // Thursday
    expect(s.getDay()).toBe(1);
    expect(s.getDate()).toBe(14);
  });
  it('due when no backup since the slot', () => {
    expect(isDue('nightly', null, at('2026-12-15T10:00:00'))).toBe(true);
    expect(isDue('nightly', at('2026-12-15T03:00:00').toISOString(), at('2026-12-15T10:00:00'))).toBe(false);
    expect(isDue('nightly', at('2026-12-14T23:00:00').toISOString(), at('2026-12-15T10:00:00'))).toBe(true);
    expect(isDue('manual', null, at('2026-12-15T10:00:00'))).toBe(false);
    expect(isDue('weekly', at('2026-12-14T09:00:00').toISOString(), at('2026-12-19T10:00:00'))).toBe(false);
  });
  it('next slot', () => {
    expect(nextSlot('nightly', at('2026-12-15T10:00:00')).getDate()).toBe(16);
  });
  it('prunes past the newest 8 of each kind', () => {
    const daily = Array.from({ length: 10 }, (_, i) => backupName(at(`2026-12-${String(i + 1).padStart(2, '0')}T02:00:00`)));
    const weekly = ['recomp90-weekly-2026-12-01.json'];
    const p = toPrune([...daily, ...weekly, 'other.json']);
    expect(p).toEqual([daily[1], daily[0]]);
  });
  it('weekly copy when none in 7 days', () => {
    expect(needsWeekly([], at('2026-12-15T10:00:00'))).toBe(true);
    expect(needsWeekly(['recomp90-weekly-2026-12-12.json'], at('2026-12-15T10:00:00'))).toBe(false);
    expect(needsWeekly(['recomp90-weekly-2026-12-01.json'], at('2026-12-15T10:00:00'))).toBe(true);
  });
  it('plain-words errors', () => {
    expect(friendlyError(new Error('java.lang.SecurityException: Permission Denial'))).toMatch(/Folder access was removed/);
    expect(friendlyError(new Error('ENOSPC'))).toMatch(/full/);
  });
});

describe('backup file', () => {
  const b: Backup = {
    app: 'recomp90',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: '2026-12-15T20:00:00.000Z',
    tables: {
      sessions: [{ date: '2026-12-01', status: 'completed' }, { date: '2026-12-02', status: 'in_progress' }],
      check_ins: [{ date: '2026-12-01', data: JSON.stringify({ weightKg: 80 }) }, { date: '2026-12-03', data: '{}' }],
      meal_logs: [{ date: '2026-12-03', slot: 'lunch' }, { date: '2026-12-03', slot: 'extra' }],
      param_versions: [{ version: 1 }],
    },
  };
  it('summarizes counts', () => {
    const s = summarize(b);
    expect(s).toMatchObject({ days: 3, workouts: 1, meals: 1, weighIns: 1, settingsVersions: 1, firstDay: '2026-12-01', lastDay: '2026-12-03' });
  });
  it('rejects bad files with a reason', () => {
    expect(parseBackup('nope')).toMatchObject({ ok: false });
    expect(parseBackup('{"app":"x"}')).toMatchObject({ ok: false, reason: 'This file is not a Recomp90 backup.' });
    expect(parseBackup(JSON.stringify({ ...b, schemaVersion: 999 }))).toMatchObject({ ok: false });
    expect(parseBackup(JSON.stringify(b)).ok).toBe(true);
  });
});
