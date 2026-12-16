import type {
  Decision,
  DaySlot,
  EngineInput,
  ISODate,
  Muscle,
  PlannedDay,
  PlannedSession,
  Readiness,
  ReadinessInputs,
  RunType,
  TemplateId,
} from './types';
import { addDays, diffDays, weekday, weekStart } from './dates';
import { TEMPLATES } from './knowledge/templates';
import { getExercise, EXERCISES } from './knowledge/exercises';
import { buildSession } from './planner/session';
import { planWeekRuns } from './planner/runs';
import { loadState, type LoadState } from './models/load';
import { readinessScore, normalSleep, baselineRhr, sleepDebt, type ReadinessResult } from './models/readiness';
import { blockPosition, programWeek, rirOffset, poorReadinessDays } from './models/program';
import { estimateEnergy, type EnergyEstimate } from './models/energy';
import { liftHistory, liftStatus, type LiftStatus } from './models/strength';
import { musclesOf, hardSetsByMuscle } from './models/volume';
import { nutritionReview, type NutritionReview } from './models/review';
import { coachingDecisions, plateauOffers, type PlateauOffer } from './models/coaching';
import { cycleOf, proposeGoals, type Goal } from './models/goals';

export const ENGINE_VERSION = '0.1.0';

export interface LiftSummary {
  exerciseId: string;
  name: string;
  e1rm: number | null;
  status: LiftStatus;
  points: { date: ISODate; e1rm: number }[];
}

export interface EngineOutput {
  engineVersion: string;
  today: ISODate;
  programWeek: number;
  block: number;
  blockWeek: number;
  deload: boolean;
  deloadReason: string | null;
  paused: { reason: string } | null;
  load: LoadState;
  energy: EnergyEstimate;
  review: NutritionReview;
  /** Suggested calorie change waiting for the user (0 = none). */
  pendingKcalChange: number;
  /** Id of the current 2-week review window. */
  reviewKey: ISODate;
  testWeek: boolean;
  maintenance: boolean;
  plateaus: PlateauOffer[];
  goalCycle: { index: number; start: ISODate; end: ISODate; proposed: Goal[] };
  readinessToday: ReadinessResult | null;
  week: PlannedDay[];
  lifts: LiftSummary[];
  weeklyHardSets: Partial<Record<Muscle, number>>;
  decisions: Decision[];
}

export interface SessionRequest {
  date: ISODate;
  templateId: TemplateId;
  mode?: 'standard' | 'express' | 'evening';
  readiness?: ReadinessInputs;
  swaps?: Record<string, string>;
}

export function slotOn(input: EngineInput, date: ISODate): DaySlot {
  return input.dayOverrides?.[date]?.slot ?? input.profile.weekLayout[weekday(date)];
}

/** Body weight on a date: latest weigh-in on or before it, else start weight. */
export function bodyWeightOn(input: EngineInput, d: ISODate): number {
  let best: { date: string; w: number } | null = null;
  for (const c of input.checkIns) {
    if (c.weightKg != null && c.date <= d && (!best || c.date > best.date)) best = { date: c.date, w: c.weightKg };
  }
  return best?.w ?? input.profile.startWeightKg;
}

function safetyPause(input: EngineInput): { reason: string } | null {
  const recent = input.checkIns.filter((c) => diffDays(input.today, c.date) >= 0 && diffDays(input.today, c.date) <= 1);
  if (recent.some((c) => c.medicalRedFlag)) {
    return { reason: 'You reported a medical red flag (chest pain, fainting, numbness or severe breathlessness). Training is paused. Please get checked by a doctor, then clear the flag in Settings.' };
  }
  const m = input.profile.mode;
  if (m?.kind === 'sick' && m.until >= input.today) {
    return { reason: `Sick mode until ${m.until}. Training paused: rest, eat well, and walk if you feel up to it. The program week waits for you.` };
  }
  if (recent.some((c) => c.date === input.today && (c.tags ?? []).includes('sickBelowNeck'))) {
    return { reason: 'Illness below the neck (fever, chest, stomach): no training today. Gap rules apply when you return.' };
  }
  return null;
}

function earlyDeload(input: EngineInput, load: LoadState, lifts: LiftSummary[]): string | null {
  const signals: string[] = [];
  if (load.ratio != null && load.ratio > 1.5) signals.push(`load ratio ${load.ratio.toFixed(2)}`);
  const regressing = lifts.filter((l) => l.status === 'regressing').length;
  if (regressing >= 2) signals.push(`${regressing} lifts going backwards`);
  if (poorReadinessDays(input.checkIns, input.today) >= 4) signals.push('Yellow or Red readiness on 4+ of the last 7 days');
  return signals.length >= 2 ? `Early deload: ${signals.join(' and ')}.` : null;
}

function readinessFor(input: EngineInput, ri: ReadinessInputs | undefined, templateId: TemplateId | null, load: LoadState): ReadinessResult | null {
  const checkIn = input.checkIns.find((c) => c.date === input.today);
  const merged: ReadinessInputs = {
    rating: ri?.rating ?? checkIn?.readiness,
    sleepHours: ri?.sleepHours ?? checkIn?.sleepHours,
    energy: ri?.energy ?? checkIn?.energy,
    soreness: ri?.soreness ?? checkIn?.soreness,
    restingHr: ri?.restingHr ?? checkIn?.restingHr,
  };
  if (!merged.rating && merged.sleepHours == null && merged.energy == null && !merged.soreness) return null;
  const targets = templateId ? musclesOf(TEMPLATES[templateId].slots.map((s) => s.exerciseId)) : [];
  return readinessScore({
    inputs: merged,
    targetMuscles: targets,
    normalSleepH: normalSleep(input.checkIns, input.today),
    loadRatio: load.ratio,
    baselineRhr: baselineRhr(input.checkIns, input.today),
  });
}

export function liftSummaries(input: EngineInput): LiftSummary[] {
  const ids = new Set<string>();
  // Bodyweight-only moves have no meaningful load-based 1RM; they are tracked by reps.
  for (const s of input.sessions) for (const set of s.sets) if (EXERCISES[set.exerciseId] && EXERCISES[set.exerciseId].loadType !== 'bodyweight') ids.add(set.exerciseId);
  return [...ids].map((id) => {
    const ex = getExercise(id);
    const pts = liftHistory(ex, input.sessions, (d) => bodyWeightOn(input, d), input.params.rirBias);
    const st = liftStatus(pts);
    return { exerciseId: id, name: ex.name, e1rm: st.trend, status: st.status, points: pts };
  });
}

interface Context {
  testWeek: boolean;
  pw: number;
  block: number;
  blockWeek: number;
  deload: boolean;
  deloadReason: string | null;
  load: LoadState;
  lifts: LiftSummary[];
}

function context(input: EngineInput): Context {
  const pw = programWeek(input.profile.programStart, input.sessions, input.today);
  const pos = blockPosition(pw, input.params);
  const load = loadState(input.sessions, input.runs, input.today);
  const lifts = liftSummaries(input);
  const forced = !!input.profile.deloadUntil && input.profile.deloadUntil >= input.today;
  const early = pos.isDeload ? null : forced ? 'Deload mode on: about half the sets, same weights, 3+ reps left.' : earlyDeload(input, load, lifts);
  return {
    testWeek: pos.isDeload && pos.block % 3 === 0,
    pw,
    block: pos.block,
    blockWeek: pos.blockWeek,
    deload: pos.isDeload || early != null,
    deloadReason: pos.isDeload ? `Planned deload: week ${pos.blockWeek} of block ${pos.block}. About half the sets, same weights, 3+ RIR.` : early,
    load,
    lifts,
  };
}

/** Build one gym session on demand (Today screen, Express, evening fallback, swaps). */
export function planSession(input: EngineInput, req: SessionRequest, ctx = context(input)): PlannedSession {
  const r = req.date === input.today ? readinessFor(input, req.readiness, req.templateId, ctx.load) : null;
  const readiness: Readiness = r?.color ?? 'green';
  const standing: Record<string, string> = {};
  for (const [slot, sw] of Object.entries(input.profile.exerciseSwaps ?? {})) if (!sw.until || sw.until >= req.date) standing[slot] = sw.exerciseId;
  const session = buildSession({
    date: req.date,
    templateId: req.templateId,
    mode: req.mode ?? 'standard',
    readiness,
    history: input.sessions,
    bodyWeightKg: bodyWeightOn(input, req.date),
    params: input.params,
    programWeek: ctx.pw,
    block: ctx.block,
    blockWeek: ctx.blockWeek,
    rirOffset: rirOffset(ctx.block, ctx.blockWeek),
    deload: ctx.deload,
    deloadReason: ctx.deloadReason ?? undefined,
    sleepDebt: sleepDebt(input.checkIns, input.today),
    swaps: { ...standing, ...req.swaps },
  });
  for (const e of session.exercises) {
    if ((input.profile.pausedReps?.[e.exerciseId] ?? '') >= req.date) e.note += ' Plateau breaker: add a 1-second pause at the stretch on every rep.';
    if (standing[e.slotExerciseId] === e.exerciseId) e.note += ' (Standing swap.)';
  }
  if (ctx.testWeek) {
    session.decisions.push({ ruleId: 'assessment.testWeek', tier: 4, date: req.date, explanation: 'Test week: light sessions plus benchmarks (max push-ups, max pull-ups, 5 km time trial, full measurements). Log them in Progress.' });
  }
  return session;
}

/** Full engine pass: state + this week's plan (Mon-Sun) + decisions. */
export function runEngine(input: EngineInput): EngineOutput {
  const ctx = context(input);
  const decisions: Decision[] = [];
  const paused = safetyPause(input);
  if (paused) decisions.push({ ruleId: 'safety.pause', tier: 1, date: input.today, explanation: paused.reason });
  if (ctx.deload && ctx.deloadReason) decisions.push({ ruleId: 'recovery.deload', tier: 2, date: input.today, explanation: ctx.deloadReason });

  const energy = estimateEnergy({
    profile: input.profile,
    params: input.params,
    checkIns: input.checkIns,
    waterEvents: input.waterEvents,
    today: input.today,
  });
  decisions.push({ ruleId: 'nutrition.energy', tier: 6, date: input.today, explanation: energy.explanation });
  const review = nutritionReview({
    profile: input.profile,
    checkIns: input.checkIns,
    measurements: input.measurements,
    liftPoints: ctx.lifts.map((l) => l.points),
    today: input.today,
  });
  if (review.ready) decisions.push({ ruleId: review.ruleId, tier: 6, date: input.today, explanation: review.explanation });
  const maintenance = !!input.profile.maintenanceUntil && input.profile.maintenanceUntil >= input.today;
  // "Ask before applying": a suggested calorie change waits for Keep or Apply on the 2-week review.
  const reviewKey = cycleOf(input.profile.programStart, input.today).start;
  const decided = input.profile.kcalReview?.key === reviewKey ? input.profile.kcalReview : null;
  const pendingKcalChange = review.kcalChange && input.profile.askBeforeChanges && !decided ? review.kcalChange : 0;
  const appliedChange = review.kcalChange && (!input.profile.askBeforeChanges || decided?.accepted) ? review.kcalChange : 0;
  const baseKcal = maintenance ? Math.round(energy.tdee / 10) * 10 : energy.targetKcal + appliedChange;
  if (maintenance) decisions.push({ ruleId: 'nutrition.dietBreak', tier: 6, date: input.today, explanation: `Diet break until ${input.profile.maintenanceUntil}: eating at maintenance (${Math.round(energy.tdee)} kcal).` });
  const plateaus = plateauOffers(ctx.lifts, ctx.deload || (ctx.load.ratio ?? 0) > 1.3);
  decisions.push(...coachingDecisions(input, plateaus));
  const cyc = cycleOf(input.profile.programStart, input.today);

  const monday = weekStart(input.today);
  const days: PlannedDay[] = [];
  const runDays: { date: ISODate; runType: RunType }[] = [];
  for (let i = 0; i < 7; i++) {
    const date = addDays(monday, i);
    const slot = slotOn(input, date);
    if (slot.kind === 'run') runDays.push({ date, runType: slot.runType });
  }
  const plannedRuns = planWeekRuns({ runs: input.runs, weekMonday: monday, programWeek: ctx.pw, deload: ctx.deload, days: runDays });

  const todayReadiness = readinessFor(input, undefined, null, ctx.load);

  for (let i = 0; i < 7; i++) {
    const date = addDays(monday, i);
    const wd = weekday(date);
    const slot = slotOn(input, date);
    const override = input.dayOverrides?.[date];
    const isRunDay = slot.kind === 'run';
    let status: PlannedDay['status'] = date < input.today ? 'missed' : date === input.today ? 'today' : 'planned';
    const day: PlannedDay = {
      date,
      weekday: wd,
      slot,
      status,
      kcalTarget: baseKcal + (isRunDay ? input.profile.runDayCarbBumpKcal : 0),
      proteinTarget: input.profile.proteinTargetG,
    };
    if (override?.reason === 'skipped' || override?.reason === 'movedAway') {
      day.status = 'skipped';
    } else if (slot.kind === 'rest') {
      day.status = date < input.today ? 'done' : status;
    } else if (slot.kind === 'gym') {
      const done = input.sessions.some((s) => s.date === date && (s.templateId === slot.templateId || s.templateId == null));
      if (done) day.status = 'done';
      if (!paused && date >= input.today) day.session = planSession(input, { date, templateId: slot.templateId }, ctx);
    } else {
      const done = input.runs.some((r) => r.date === date);
      if (done) day.status = 'done';
      const run = plannedRuns.find((r) => r.date === date);
      if (run && !paused) day.run = run;
      if (!done && date < input.today && slot.runType !== 'long') day.kcalTarget -= input.profile.runDayCarbBumpKcal;
    }
    days.push(day);
  }

  const weekSessions = input.sessions.filter((s) => s.date >= monday && s.date <= addDays(monday, 6));
  return {
    engineVersion: ENGINE_VERSION,
    today: input.today,
    programWeek: ctx.pw,
    block: ctx.block,
    blockWeek: ctx.blockWeek,
    deload: ctx.deload,
    deloadReason: ctx.deloadReason,
    paused,
    load: ctx.load,
    energy,
    review,
    pendingKcalChange,
    reviewKey,
    testWeek: ctx.testWeek,
    maintenance,
    plateaus,
    goalCycle: { ...cyc, proposed: proposeGoals(input, cyc.start) },
    readinessToday: todayReadiness,
    week: days,
    lifts: ctx.lifts,
    weeklyHardSets: hardSetsByMuscle(weekSessions),
    decisions,
  };
}
