import type { SQLiteDatabase } from 'expo-sqlite';
import { addDays, type EngineInput, type ISODate, type Profile } from '@/engine';
import { getProfile, recordDecisions, saveProfile, getParams } from '@/data/repo';

export type ModeKind = 'normal' | 'travel' | 'sick' | 'deload';

export const MODE_INFO: Record<ModeKind, { label: string; sub: string; days: number }> = {
  normal: { label: 'Normal', sub: 'Full plan', days: 0 },
  travel: { label: 'Travel', sub: '30-min hotel gym or bodyweight circuit', days: 5 },
  sick: { label: 'Sick', sub: 'Training pauses, keep eating well', days: 3 },
  deload: { label: 'Deload', sub: 'Half the sets, same weights, 1 week', days: 7 },
};

export function currentMode(p: Profile, today: ISODate): ModeKind {
  return p.mode && p.mode.until >= today ? p.mode.kind : 'normal';
}

/** Turn a coach mode on until a date (or back to Normal). Logged in the coach log. */
export async function setMode(db: SQLiteDatabase, kind: ModeKind, today: ISODate, days?: number): Promise<void> {
  const p = await getProfile(db);
  const until = addDays(today, Math.max(0, (days ?? MODE_INFO[kind].days) - 1));
  const next: Profile = { ...p, mode: kind === 'normal' ? undefined : { kind, until }, deloadUntil: kind === 'deload' ? until : kind === 'normal' ? undefined : p.deloadUntil };
  await saveProfile(db, next);
  const params = await getParams(db);
  await recordDecisions(db, [{ ruleId: 'mode.' + kind, tier: 3, date: today, explanation: kind === 'normal' ? 'Back to Normal mode.' : `${MODE_INFO[kind].label} mode on until ${until}. ${MODE_INFO[kind].sub}.` }], params.version);
}

/** Travel mode swaps each exercise to its dumbbell or hotel-gym option. */
export function travelSwaps(input: EngineInput, ids: string[], exercises: Record<string, { swaps: { tier2: string[] } }>): Record<string, string> {
  if (currentMode(input.profile, input.today) !== 'travel') return {};
  const out: Record<string, string> = {};
  for (const id of ids) {
    const t2 = exercises[id]?.swaps.tier2[0];
    if (t2 && exercises[t2]) out[id] = t2;
  }
  return out;
}
