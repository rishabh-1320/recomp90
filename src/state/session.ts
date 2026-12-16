import type { SQLiteDatabase } from 'expo-sqlite';
import { EXERCISES, planSession, type EngineInput, type ISODate, type PlannedSession, type TemplateId } from '@/engine';
import { getCheckIn, getParams, recordDecisions, startSession, type Variant } from '@/data/repo';
import { travelSwaps } from './modes';

export type Version = 'full' | 'short' | 'evening';

/** The session for a date in the chosen version, with travel swaps when Travel mode is on. */
export function sessionFor(input: EngineInput, date: ISODate, templateId: TemplateId, version: Version): PlannedSession {
  const base = planSession(input, { date, templateId });
  const swaps = travelSwaps(
    input,
    base.exercises.map((e) => e.slotExerciseId),
    EXERCISES,
  );
  return planSession(input, { date, templateId, mode: version === 'short' ? 'express' : version === 'evening' ? 'evening' : 'standard', swaps });
}

export async function begin(db: SQLiteDatabase, plan: PlannedSession, variant: Variant): Promise<string> {
  const ci = await getCheckIn(db, plan.date);
  try {
    // Coach log: progression and recovery choices for this session.
    await recordDecisions(db, plan.decisions.filter((d) => d.tier <= 5), (await getParams(db)).version);
  } catch {}
  return startSession(db, plan, variant, ci ? { rating: ci.readiness, sleepHours: ci.sleepHours, energy: ci.energy, soreness: ci.soreness } : undefined);
}
