import type { SQLiteDatabase } from 'expo-sqlite';
import { getExercise, type ISODate } from '@/engine';
import { deleteDecision, getProfile, recentDecisions, saveProfile, today } from '@/data/repo';
import { setMode } from './modes';

export type LogKind = 'train' | 'food' | 'plan';
export type Entry = Awaited<ReturnType<typeof recentDecisions>>[number] & { kind: LogKind; title: string; undo: boolean };

const TRAIN = ['progression.', 'recovery.', 'safety.', 'plateau.', 'assessment.', 'consistency.', 'preferences.', 'swap.'];

export function kindOf(ruleId: string): LogKind {
  if (TRAIN.some((p) => ruleId.startsWith(p))) return 'train';
  if (ruleId.startsWith('nutrition.')) return 'food';
  return 'plan';
}

const RULE_TITLE: Record<string, string> = {
  'progression.double': 'Weight up',
  'progression.micro': 'Small weight step',
  'progression.backoff': 'Weight down',
  'progression.tooEasy': 'Too easy: weight up',
  'recovery.deload': 'Deload week',
  'recovery.red': 'Recovery day',
  'recovery.yellow': 'Lighter day',
  'recovery.sleepDebt': 'Effort capped for sleep',
  'safety.pause': 'Training paused',
  'safety.jointPain': 'Swapped a painful exercise',
  'consistency.gap': 'Easing back in',
  'consistency.express': 'Short session',
  'plateau.swap': 'Plateau: swapped exercise',
  'plateau.pause': 'Plateau: paused reps',
  'plateau.audit': 'Plateau: check the basics',
  'tune.weekly': 'Settings tuned',
  'mode.normal': 'Normal mode',
  'mode.travel': 'Travel mode',
  'mode.sick': 'Sick mode',
  'mode.deload': 'Deload mode',
  'nutrition.dietBreak': 'Diet break',
};

/** Coach log entries, newest first, with plain titles and whether Undo works. */
export async function loadCoachLog(db: SQLiteDatabase, limit = 80): Promise<Entry[]> {
  const rows = await recentDecisions(db, limit);
  const seen = new Set<string>();
  return rows.map((r) => {
    const key = r.rule_id.split('.')[0] + (r.target ?? '');
    const latest = !seen.has(key);
    seen.add(key);
    const ex = r.target ? safeName(r.target) : null;
    const base = RULE_TITLE[r.rule_id] ?? (r.rule_id.startsWith('nutrition.') ? 'Calorie review' : r.rule_id.replace(/\./g, ' · '));
    const undo = latest && (r.rule_id === 'plateau.swap' || r.rule_id === 'plateau.pause' || (r.rule_id.startsWith('mode.') && r.rule_id !== 'mode.normal') || r.rule_id.startsWith('nutrition.review') || r.rule_id === 'nutrition.stall' || r.rule_id === 'nutrition.tooFast');
    return { ...r, kind: kindOf(r.rule_id), title: ex ? `${ex}: ${base.toLowerCase()}` : base, undo };
  });
}

function safeName(id: string): string | null {
  try {
    return getExercise(id).name;
  } catch {
    return null;
  }
}

/** Undo returns the old value where the change is a stored choice. */
export async function undoEntry(db: SQLiteDatabase, e: Entry, reviewKey: ISODate): Promise<void> {
  const p = await getProfile(db);
  if (e.rule_id === 'plateau.swap' && e.target) {
    const next = { ...(p.exerciseSwaps ?? {}) };
    delete next[e.target];
    await saveProfile(db, { ...p, exerciseSwaps: next });
  } else if (e.rule_id === 'plateau.pause' && e.target) {
    const next = { ...(p.pausedReps ?? {}) };
    delete next[e.target];
    await saveProfile(db, { ...p, pausedReps: next });
  } else if (e.rule_id.startsWith('mode.')) {
    await setMode(db, 'normal', today());
  } else if (e.rule_id.startsWith('nutrition.')) {
    await saveProfile(db, { ...p, askBeforeChanges: true, kcalReview: { key: reviewKey, accepted: false } });
  }
  await deleteDecision(db, e.id);
}
