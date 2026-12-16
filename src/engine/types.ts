/**
 * Core domain types for the Recomp90 engine.
 * The engine is pure: (profile + logs + knowledge + params) -> (derived state + plan + decisions).
 * No UI, storage or platform code may be imported from this folder.
 */

export type ISODate = string; // YYYY-MM-DD (local calendar date)

export type Muscle =
  | 'lats'
  | 'upperBack'
  | 'sideDelts'
  | 'frontDelts'
  | 'rearDelts'
  | 'chest'
  | 'upperChest'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'calves'
  | 'abs'
  | 'erectors';

export type Pattern =
  | 'horizontalPush'
  | 'inclinePush'
  | 'verticalPush'
  | 'verticalPull'
  | 'horizontalPull'
  | 'squat'
  | 'hinge'
  | 'lunge'
  | 'legCurl'
  | 'calfRaise'
  | 'lateralRaise'
  | 'fly'
  | 'curl'
  | 'tricepExt'
  | 'core';

export type LoadType = 'barbell' | 'dumbbell' | 'machine' | 'cable' | 'bodyweight' | 'assisted';

export type AxialLoad = 'low' | 'medium' | 'high';

export interface Exercise {
  id: string;
  name: string;
  pattern: Pattern;
  loadType: LoadType;
  /** Compound lifts use 6-10 reps and wider RIR; isolations 10-20. */
  kind: 'compound' | 'isolation';
  region: 'upper' | 'lower' | 'core';
  /** Fraction of a hard set credited to each muscle (0-1). */
  stimulus: Partial<Record<Muscle, number>>;
  /** Whole-body fatigue, 1-5. */
  systemicFatigue: number;
  axial: AxialLoad;
  /** Effect on next-day run quality, 0-3. */
  runInterference: number;
  /** How much form matters, 1-3. */
  skill: number;
  /** Smallest useful load jump in kg (total load; per-hand for dumbbells). */
  increment: number;
  /** Starting load before any data (kg). For assisted: assistance kg. */
  startLoad: number;
  /** Tier 1 (busy gym) and tier 2 (dumbbell / hotel) swap ids. */
  swaps: { tier1: string[]; tier2: string[] };
  cue?: string;
  /** Load is per hand (dumbbells), displayed as "x2". */
  perHand?: boolean;
  /** Reps are per leg/arm. */
  perSide?: boolean;
}

export interface TemplateSlot {
  exerciseId: string;
  sets: number;
  repMin: number;
  repMax: number;
  restSec: number;
  tempo?: string;
  /** Target reps in reserve at block week with no offset. */
  targetRir: number;
  /** Slots sharing a group id are performed as a superset. */
  supersetGroup?: string;
  /** Lower = more important; used for time trimming and Express mode. */
  priority: number;
}

export type TemplateId = 'A' | 'B' | 'C';

export interface WorkoutTemplate {
  id: TemplateId;
  name: string;
  focus: string;
  slots: TemplateSlot[];
  /** Express (35 min) slots with their own set counts. */
  express: TemplateSlot[];
}

export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Sunday (JS convention)

export type RunType = 'easy' | 'tempo' | 'long';

export type DaySlot =
  | { kind: 'rest' }
  | { kind: 'gym'; templateId: TemplateId }
  | { kind: 'run'; runType: RunType };

export interface Profile {
  name: string;
  sex: 'male' | 'female';
  birthYear: number;
  heightCm: number;
  startWeightKg: number;
  /** First day of the program (assessment week starts here). */
  programStart: ISODate;
  restDay: Weekday;
  gymStart: string; // "08:00"
  gymEnd: string; // "09:00"
  /** Weekly layout, index = weekday (0 = Sunday). */
  weekLayout: DaySlot[];
  goal: 'recomp' | 'leanGain' | 'maintenance' | 'race10k' | 'strength';
  /** Target loss rate, fraction of body weight per week (0.005 = 0.5%). */
  lossRatePerWeek: number;
  proteinTargetG: number;
  runDayCarbBumpKcal: number;
  activityFactor: number;
  loggingMode: 'full' | 'standard' | 'minimum';
  /** Default diet mode for new days. */
  dietMode?: 'eggetarian' | 'veg' | 'wholeFood' | 'eatingOut';
  /** PRD 8.4: ramp protein to ~120 g in Week 1. */
  week1ProteinRamp?: boolean;
  /** Standing swaps: slot exercise id -> replacement (optionally until a date). */
  exerciseSwaps?: Record<string, { exerciseId: string; until?: ISODate }>;
  /** Exercises with a 1-second pause added (plateau breaker). */
  pausedReps?: Record<string, ISODate>;
  /** Diet break: eat at maintenance until this date. */
  maintenanceUntil?: ISODate;
  /** Coach mode chosen by the user (Normal when unset or past the end date). */
  mode?: { kind: 'travel' | 'sick' | 'deload'; until: ISODate };
  /** Coach changes wait for a Keep / Apply answer. */
  askBeforeChanges?: boolean;
  /** Answer to the current 2-week calorie review. */
  kcalReview?: { key: ISODate; accepted: boolean };
  /** Deload mode: forces a deload week until this date. */
  deloadUntil?: ISODate;
  /** Weekly menu rotation; Shuffle bumps it. */
  menuSeed?: number;
}

/** Self-tuned or user-set values. Versioned by the app. */
export interface TunableParams {
  version: number;
  /** Added to logged RIR to correct beginner under-estimation. */
  rirBias: number;
  /** Override of starting TDEE (kcal); null = Mifflin-St Jeor estimate. */
  tdeeKcal: number | null;
  /** Minutes per set (incl. rest) by kind. */
  minutesPerSet: { compound: number; isolation: number; supersetPair: number };
  /** Lifting minutes available in a standard session (8:05-8:58). */
  sessionBudgetMin: number;
  expressBudgetMin: number;
  /** Weeks of accumulation before a planned deload week. */
  blockAccumulationWeeks: number;
}

export type Readiness = 'green' | 'yellow' | 'red';

export interface ReadinessInputs {
  rating?: Readiness;
  sleepHours?: number;
  /** 1-5 */
  energy?: number;
  /** 0-3 per muscle */
  soreness?: Partial<Record<Muscle, number>>;
  restingHr?: number;
  /** Daily steps (Health Connect). */
  steps?: number;
}

export interface SetLog {
  exerciseId: string;
  setNo: number;
  weightKg: number;
  reps: number;
  /** null = not entered (defaults to target, lower confidence). */
  rir: number | null;
  formFlag?: boolean;
  painFlag?: boolean;
  swappedFrom?: string;
  /** Warm-up sets do not count. */
  warmup?: boolean;
  /** RIR calibration: set taken to true failure, with the reps predicted beforehand. */
  failureTest?: boolean;
  predictedReps?: number;
}

export type SessionMode = 'standard' | 'express' | 'evening' | 'travel' | 'deload' | 'technique';

export interface SessionLog {
  id: string;
  date: ISODate;
  templateId: TemplateId | null;
  mode: SessionMode;
  readiness?: ReadinessInputs;
  /** 1-10 */
  sessionRpe?: number;
  durationMin?: number;
  /** true = logged during the workout, false = logged afterwards from memory. */
  loggedLive: boolean;
  sets: SetLog[];
  painFlags?: string[];
  notes?: string;
}

export interface RunLog {
  id: string;
  date: ISODate;
  runType: RunType;
  distanceKm: number;
  durationMin: number;
  /** 1-10 */
  rpe?: number;
  legsFeel?: 'fresh' | 'ok' | 'heavy';
  /** pain 0-10 by site */
  pain?: Partial<Record<'shin' | 'knee' | 'foot' | 'hip' | 'other', number>>;
  walkBreaks?: boolean;
}

export type DayTag = 'travel' | 'sick' | 'sickBelowNeck' | 'workStress' | 'lateNight' | 'socialMeal' | 'noGym' | 'highSalt';

export interface DailyCheckIn {
  date: ISODate;
  weightKg?: number;
  /** Where the weight came from (scale sync or typed in) and when. */
  weightSource?: 'scale' | 'manual';
  weighTime?: string;
  sleepHours?: number;
  restingHr?: number;
  /** Daily steps (Health Connect). */
  steps?: number;
  readiness?: Readiness;
  energy?: number;
  soreness?: Partial<Record<Muscle, number>>;
  tags?: DayTag[];
  /** Estimated intake for the day (kcal), from meal logs. */
  intakeKcal?: number;
  proteinG?: number;
  /** Share of main meals eaten as planned that day (0-1), from meal logs. */
  mealAdherence?: number;
  /** Medical red flag reported (chest pain, fainting, numbness, severe breathlessness). */
  medicalRedFlag?: boolean;
}

export interface Measurement {
  date: ISODate;
  waistCm?: number;
  bodyFatPct?: number;
  muscleKg?: number;
  hydrationPct?: number;
  chestCm?: number;
  armCm?: number;
  thighCm?: number;
  hipsCm?: number;
  /** Local file URIs of progress photos (front, side, back). */
  photos?: string[];
  /** Benchmarks (Day 1, test weeks). */
  maxPushups?: number;
  maxPullups?: number;
  /** Assistance kg used for the best pull-up set, if any. */
  pullupAssistKg?: number;
  fiveKMin?: number;
  deadHangSec?: number;
}

/** Events that shift water weight and freeze the energy model for 2 weeks. */
export interface WaterEvent {
  date: ISODate;
  kind: 'creatineStart' | 'loadJump' | 'carbChange' | 'gapReturn';
}

export interface EngineInput {
  today: ISODate;
  profile: Profile;
  params: TunableParams;
  sessions: SessionLog[];
  runs: RunLog[];
  checkIns: DailyCheckIn[];
  measurements: Measurement[];
  waterEvents: WaterEvent[];
  /** Per-date changes from the rescheduler (moved or skipped sessions). */
  dayOverrides?: Record<ISODate, DayOverride>;
}

export interface DayOverride {
  slot: DaySlot;
  reason: 'skipped' | 'movedAway' | 'movedHere' | 'travel';
  note?: string;
}

export interface PlannedExercise {
  exerciseId: string;
  /** Original template exercise when swapped. */
  slotExerciseId: string;
  sets: number;
  repMin: number;
  repMax: number;
  /** Reps to aim for on every set this session. */
  targetReps: number;
  targetRir: number;
  /** Prescribed load (kg). null = find working weight (assessment). */
  loadKg: number | null;
  restSec: number;
  tempo?: string;
  supersetGroup?: string;
  priority: number;
  /** Barbell ramp-up warm-up sets to show. */
  warmups: { weightKg: number; reps: number }[];
  /** Short reason for this prescription. */
  note: string;
  /** Previous session's sets, for ghost values. */
  last?: { weightKg: number; reps: number; rir: number | null }[];
  assessment?: boolean;
}

export interface PlannedSession {
  date: ISODate;
  templateId: TemplateId;
  name: string;
  mode: SessionMode;
  programWeek: number;
  blockWeek: number;
  exercises: PlannedExercise[];
  estimatedMinutes: number;
  readiness: Readiness;
  /** Rule ids and plain explanations applied while building this session. */
  decisions: Decision[];
}

export interface PlannedRun {
  date: ISODate;
  runType: RunType;
  distanceKm: number;
  runWalk: boolean;
  note: string;
}

export interface PlannedDay {
  date: ISODate;
  weekday: Weekday;
  slot: DaySlot;
  status: 'planned' | 'done' | 'missed' | 'skipped' | 'today';
  session?: PlannedSession;
  run?: PlannedRun;
  kcalTarget: number;
  proteinTarget: number;
}

export type RuleTier = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface Decision {
  ruleId: string;
  tier: RuleTier;
  date: ISODate;
  /** One plain sentence. */
  explanation: string;
  /** Optional affected entity (exercise id, muscle, etc.) */
  target?: string;
}
