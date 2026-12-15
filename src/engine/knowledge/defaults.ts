import type { Profile, TunableParams } from '../types';

export const DEFAULT_PARAMS: TunableParams = {
  version: 1,
  rirBias: 0,
  tdeeKcal: null,
  minutesPerSet: { compound: 2.5, isolation: 1.75, supersetPair: 2.5 },
  sessionBudgetMin: 53,
  expressBudgetMin: 30,
  blockAccumulationWeeks: 4,
};

/** Pre-loaded profile from the PRD; editable in Settings. */
export function defaultProfile(programStart: string): Profile {
  return {
    name: 'Rishabh',
    sex: 'male',
    birthYear: 2000,
    heightCm: 178,
    startWeightKg: 92,
    programStart,
    restDay: 1,
    gymStart: '08:00',
    gymEnd: '09:00',
    weekLayout: [
      { kind: 'run', runType: 'long' }, // Sun
      { kind: 'rest' }, // Mon
      { kind: 'gym', templateId: 'A' }, // Tue
      { kind: 'run', runType: 'easy' }, // Wed
      { kind: 'gym', templateId: 'B' }, // Thu
      { kind: 'run', runType: 'tempo' }, // Fri
      { kind: 'gym', templateId: 'C' }, // Sat
    ],
    goal: 'recomp',
    lossRatePerWeek: 0.005,
    proteinTargetG: 155,
    runDayCarbBumpKcal: 250,
    activityFactor: 1.4,
    loggingMode: 'standard',
    dietMode: 'eggetarian',
    week1ProteinRamp: false,
  };
}

/** Bar weight and plates for the plate calculator (PRD 10.4). */
export const BAR_KG = 20;
export const PLATES_KG = [20, 15, 10, 5, 2.5, 1.25];
