import type { EngineInput, SessionLog, SetLog, TemplateId } from '../types';
import { DEFAULT_PARAMS, defaultProfile } from '../knowledge/defaults';

export function baseInput(today: string, programStart = '2027-01-05'): EngineInput {
  return {
    today,
    profile: defaultProfile(programStart),
    params: { ...DEFAULT_PARAMS },
    sessions: [],
    runs: [],
    checkIns: [],
    measurements: [],
    waterEvents: [],
  };
}

let n = 0;
export function session(date: string, templateId: TemplateId | null, sets: SetLog[], extra: Partial<SessionLog> = {}): SessionLog {
  return { id: `s${++n}`, date, templateId, mode: 'standard', loggedLive: true, sets, sessionRpe: 7, durationMin: 55, ...extra };
}

export function sets(exerciseId: string, weightKg: number, reps: number[], rir: number | null = 2, extra: Partial<SetLog> = {}): SetLog[] {
  return reps.map((r, i) => ({ exerciseId, setNo: i + 1, weightKg, reps: r, rir, ...extra }));
}
