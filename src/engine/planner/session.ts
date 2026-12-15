import type {
  Decision,
  ISODate,
  PlannedExercise,
  PlannedSession,
  Readiness,
  SessionLog,
  SessionMode,
  SetLog,
  TemplateId,
  TemplateSlot,
  TunableParams,
} from '../types';
import { TEMPLATES } from '../knowledge/templates';
import { EXERCISES, getExercise } from '../knowledge/exercises';
import { barbellWarmups, prescribe, roundLoad } from '../models/progression';
import { effectiveLoad, workingSets } from '../models/strength';
import { gapAdjustment } from '../models/gaps';
import { targetRirFor } from '../models/program';
import { diffDays } from '../dates';

export interface SessionContext {
  date: ISODate;
  templateId: TemplateId;
  /** Requested mode: standard, express (35 min), evening fallback, travel. */
  mode: 'standard' | 'express' | 'evening';
  readiness: Readiness;
  history: SessionLog[];
  bodyWeightKg: number;
  params: TunableParams;
  programWeek: number;
  block: number;
  blockWeek: number;
  rirOffset: number;
  deload: boolean;
  deloadReason?: string;
  sleepDebt: boolean;
  /** Exercise swaps chosen for this session: slot exercise id -> exercise id. */
  swaps?: Record<string, string>;
}

/** Most recent session before `date` containing the exercise. */
export function lastSetsFor(history: SessionLog[], exerciseId: string, before: ISODate): SetLog[] {
  const sorted = history.filter((s) => s.date < before).sort((a, b) => b.date.localeCompare(a.date));
  for (const s of sorted) {
    const sets = workingSets(s, exerciseId);
    if (sets.length) return sets;
  }
  return [];
}

/** Exercises with a pain flag in the last 14 days. */
export function painfulExercises(history: SessionLog[], date: ISODate): Set<string> {
  const out = new Set<string>();
  for (const s of history) {
    const d = diffDays(date, s.date);
    if (d < 0 || d > 14) continue;
    for (const set of s.sets) if (set.painFlag) out.add(set.exerciseId);
  }
  return out;
}

export function estimateMinutes(exs: PlannedExercise[], params: TunableParams): number {
  const mps = params.minutesPerSet;
  let total = 0;
  const groups = new Map<string, PlannedExercise[]>();
  for (const e of exs) {
    if (e.supersetGroup) {
      const g = groups.get(e.supersetGroup) ?? [];
      g.push(e);
      groups.set(e.supersetGroup, g);
    } else {
      const kind = getExercise(e.exerciseId).kind;
      total += e.sets * (kind === 'compound' ? mps.compound : mps.isolation);
    }
    total += e.warmups.length * 1.5;
  }
  for (const g of groups.values()) {
    if (g.length === 1) {
      const kind = getExercise(g[0].exerciseId).kind;
      total += g[0].sets * (kind === 'compound' ? mps.compound : mps.isolation);
    } else {
      total += Math.max(...g.map((e) => e.sets)) * mps.supersetPair;
    }
  }
  return Math.round(total);
}

function decision(ruleId: string, tier: Decision['tier'], date: ISODate, explanation: string, target?: string): Decision {
  return { ruleId, tier, date, explanation, target };
}

export function buildSession(ctx: SessionContext): PlannedSession {
  const template = TEMPLATES[ctx.templateId];
  const decisions: Decision[] = [];
  let mode: SessionMode = ctx.mode;
  let slots: TemplateSlot[] = ctx.mode === 'express' ? template.express : template.slots;
  if (ctx.mode === 'express') decisions.push(decision('consistency.express', 4, ctx.date, 'Express mode: top exercises only, about 35 minutes.'));

  // Tier 2: Red readiness -> technique session.
  const red = ctx.readiness === 'red';
  if (red) {
    mode = 'technique';
    slots = [...template.slots].sort((a, b) => a.priority - b.priority).slice(0, 4);
    decisions.push(decision('recovery.red', 2, ctx.date, 'Red readiness: 35-minute technique session, 2 sets per exercise at 3 RIR, lighter loads.'));
  } else if (ctx.deload) {
    mode = 'deload';
    decisions.push(decision('recovery.deload', 2, ctx.date, ctx.deloadReason ?? 'Deload week: about half the sets, same weights, 3+ RIR.'));
  }
  const yellow = ctx.readiness === 'yellow';
  if (yellow) decisions.push(decision('recovery.yellow', 2, ctx.date, 'Yellow readiness: loads −5% and 1 fewer set on leg compounds.'));
  if (ctx.sleepDebt) decisions.push(decision('recovery.sleepDebt', 2, ctx.date, 'Sleep under 6 h on 3 of the last 5 nights: effort capped at 2+ RIR.'));

  // Gap since last gym session.
  const prior = ctx.history.filter((s) => s.date < ctx.date).map((s) => s.date).sort();
  const lastDate = prior[prior.length - 1];
  const gap = gapAdjustment(lastDate ? diffDays(ctx.date, lastDate) : null);
  if (gap.level !== 'none') decisions.push(decision('consistency.gap', 4, ctx.date, gap.explanation));

  const painful = painfulExercises(ctx.history, ctx.date);
  let barbellWarmupsLeft = 2;
  const exercises: PlannedExercise[] = [];

  for (const slot of slots) {
    let exId = ctx.swaps?.[slot.exerciseId] ?? slot.exerciseId;
    // Tier 1: avoid an exercise flagged painful in the last 14 days.
    if (painful.has(exId)) {
      const base = getExercise(slot.exerciseId);
      const alt = [...base.swaps.tier1, ...base.swaps.tier2, slot.exerciseId].find((id) => !painful.has(id) && EXERCISES[id]);
      if (alt && alt !== exId) {
        decisions.push(decision('safety.jointPain', 1, ctx.date, `${getExercise(exId).name} was flagged painful in the last 2 weeks: swapped to ${getExercise(alt).name}.`, exId));
        exId = alt;
      }
    }
    const ex = getExercise(exId);
    let targetRir = targetRirFor(slot.targetRir, ex.kind, ctx.rirOffset, ctx.deload || red);
    if (ctx.sleepDebt) targetRir = Math.max(2, targetRir);

    const last = lastSetsFor(ctx.history, exId, ctx.date);
    const p = prescribe(ex, slot, last, { rirBias: ctx.params.rirBias, bodyWeightKg: ctx.bodyWeightKg, targetRir });
    let load = p.loadKg;
    let sets = slot.sets;
    let targetReps = p.targetReps;
    const notes = [p.note];

    if (!p.assessment && (p.ruleId === 'progression.double' || p.ruleId === 'progression.backoff' || p.ruleId === 'progression.tooEasy' || p.ruleId === 'progression.micro')) {
      decisions.push(decision(p.ruleId, 5, ctx.date, p.note, exId));
    }

    const scaleLoad = (factor: number) => {
      if (ex.loadType === 'bodyweight') return;
      if (ex.loadType === 'assisted') {
        const eff = effectiveLoad(ex, load, ctx.bodyWeightKg) * factor;
        load = roundLoad(ex, Math.max(0, ctx.bodyWeightKg - eff));
      } else {
        load = roundLoad(ex, load * factor);
      }
    };

    if (gap.level !== 'none' && !p.assessment) {
      scaleLoad(gap.loadFactor);
      sets = Math.max(1, Math.round(sets * gap.setFactor) + gap.setDelta);
      if (gap.retest) {
        targetReps = 8;
        notes.push('Re-test: one set of 8 at about 2 RIR to reset this lift.');
      }
    }
    if (red) {
      sets = 2;
      targetRir = 3;
      if (!p.assessment) scaleLoad(0.85);
    } else if (ctx.deload) {
      sets = Math.max(1, Math.ceil(sets / 2));
    }
    if (yellow && !red) {
      if (!p.assessment) scaleLoad(0.95);
      if (ex.region === 'lower' && ex.kind === 'compound') sets = Math.max(2, sets - 1);
    }

    const warmups = ex.loadType === 'barbell' && ex.kind === 'compound' && barbellWarmupsLeft > 0 ? barbellWarmups(load) : [];
    if (warmups.length || (ex.loadType === 'barbell' && ex.kind === 'compound')) barbellWarmupsLeft--;

    exercises.push({
      exerciseId: exId,
      slotExerciseId: slot.exerciseId,
      sets,
      repMin: slot.repMin,
      repMax: Math.max(slot.repMax, p.repCap),
      targetReps,
      targetRir,
      loadKg: load,
      restSec: slot.restSec,
      tempo: slot.tempo,
      supersetGroup: slot.supersetGroup,
      priority: slot.priority,
      warmups: p.assessment ? [] : warmups,
      note: notes.join(' '),
      last: last.map((s) => ({ weightKg: s.weightKg, reps: s.reps, rir: s.rir })),
      assessment: p.assessment || undefined,
    });
  }

  // Session time budget: trim the least important sets first, never below 2; never cram.
  const budget = ctx.mode === 'express' || red ? ctx.params.expressBudgetMin : ctx.params.sessionBudgetMin;
  let minutes = estimateMinutes(exercises, ctx.params);
  const trimmed: string[] = [];
  // Fill order (design doc): keep main lifts (priority 1-2) intact longest.
  // 1) trim accessory sets to 2, 2) drop lowest-priority accessories, 3) trim main lifts to 2.
  while (minutes > budget) {
    const accessory = exercises.filter((e) => e.priority > 2 && e.sets > 2).sort((a, b) => b.priority - a.priority || b.sets - a.sets);
    if (accessory.length) {
      accessory[0].sets--;
      trimmed.push(getExercise(accessory[0].exerciseId).name);
    } else {
      const droppable = exercises.map((e, i) => ({ e, i })).filter(({ e }) => e.priority >= 3).sort((a, b) => b.e.priority - a.e.priority);
      if (droppable.length) {
        trimmed.push(getExercise(droppable[0].e.exerciseId).name + ' (dropped)');
        exercises.splice(droppable[0].i, 1);
      } else {
        const main = exercises.filter((e) => e.sets > 2).sort((a, b) => b.priority - a.priority || b.sets - a.sets);
        if (!main.length) break;
        main[0].sets--;
        trimmed.push(getExercise(main[0].exerciseId).name);
      }
    }
    minutes = estimateMinutes(exercises, ctx.params);
  }
  if (trimmed.length) {
    decisions.push(decision('constraints.timeBudget', 3, ctx.date, `Trimmed to fit ${budget} minutes: ${[...new Set(trimmed)].join(', ')}.`));
  }

  return {
    date: ctx.date,
    templateId: ctx.templateId,
    name: template.name + (mode === 'express' ? ' (Express)' : mode === 'technique' ? ' (Technique)' : mode === 'deload' ? ' (Deload)' : mode === 'evening' ? ' (Evening)' : ''),
    mode,
    programWeek: ctx.programWeek,
    blockWeek: ctx.blockWeek,
    exercises,
    estimatedMinutes: minutes + 5,
    readiness: ctx.readiness,
    decisions,
  };
}
