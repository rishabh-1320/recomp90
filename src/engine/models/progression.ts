import type { Exercise, SetLog, TemplateSlot } from '../types';
import { correctedRir, e1rm, effectiveLoad, loadFor } from './strength';
import { roundTo } from './plates';

/**
 * Next-session load and rep prescription for one exercise.
 * Rules (design doc tier 5): double progression, micro-progression when a jump
 * is > 7.5% of the load, e1RM correction when sets were far too easy, back-off
 * after failed sets. Load never rises more than 10% in one session.
 */

export interface Prescription {
  loadKg: number;
  targetReps: number;
  /** Top of rep range used this session (raised in micro-progression). */
  repCap: number;
  note: string;
  ruleId: string;
  assessment: boolean;
}

export const MAX_SESSION_JUMP = 0.1;
export const MICRO_THRESHOLD = 0.075;

export function loadStep(ex: Exercise): number {
  if (ex.loadType === 'barbell') return 2.5;
  if (ex.loadType === 'dumbbell') return ex.increment || 2.5;
  return ex.increment || 2.5;
}

export function roundLoad(ex: Exercise, kg: number): number {
  return Math.max(0, roundTo(kg, loadStep(ex)));
}

export function microCap(ex: Exercise, slot: TemplateSlot): number {
  return ex.kind === 'isolation' ? Math.max(slot.repMax, Math.min(20, slot.repMax + 5)) : slot.repMax + 2;
}

function fmtKg(kg: number): string {
  return `${Number.isInteger(kg) ? kg : kg.toFixed(1)} kg`;
}

/** Barbell jump: +5 lower / +2.5 upper, dropping to 2.5 when 5 kg is too big a share. */
function barbellJump(ex: Exercise, load: number): number {
  if (ex.region === 'lower' && load > 0 && 5 / load <= MICRO_THRESHOLD) return 5;
  return 2.5;
}

export function prescribe(
  ex: Exercise,
  slot: TemplateSlot,
  lastSets: SetLog[],
  opts: { rirBias: number; bodyWeightKg: number; targetRir: number },
): Prescription {
  const { rirBias, bodyWeightKg, targetRir } = opts;
  const sets = lastSets.filter((s) => !s.warmup && s.reps > 0);

  if (sets.length === 0) {
    return {
      loadKg: ex.startLoad,
      targetReps: slot.repMin + 1 <= slot.repMax ? slot.repMin + 1 : slot.repMin,
      repCap: slot.repMax,
      note:
        ex.loadType === 'bodyweight'
          ? `New exercise. Do clean reps and stop about 2 short of failure. Log the reps you did.`
          : ex.loadType === 'assisted'
            ? `New lift. Start at ${fmtKg(ex.startLoad)} of assistance and adjust until a set of ${slot.repMin + 2 <= slot.repMax ? slot.repMin + 2 : slot.repMax} leaves about 2 in reserve. Log the setting you settle on.`
            : `New lift. Start at ${fmtKg(ex.startLoad)} and work up to a set of ${slot.repMin + 2 <= slot.repMax ? slot.repMin + 2 : slot.repMax} at about 2 RIR. Log the weight you settle on.`,
      ruleId: 'assessment.findWorkingWeight',
      assessment: true,
    };
  }

  // Bodyweight: reps only (load = added weight).
  if (ex.loadType === 'bodyweight') {
    const minReps = Math.min(...sets.map((s) => s.reps));
    const cap = slot.repMax + 5;
    const target = Math.min(cap, Math.max(slot.repMin, minReps + 1));
    return {
      loadKg: sets[0].weightKg,
      targetReps: target,
      repCap: cap,
      note: minReps >= cap ? 'Rep cap reached. Add weight or use a harder variation.' : `Beat last time: aim for ${target} reps per set.`,
      ruleId: 'progression.reps',
      assessment: false,
    };
  }

  const assisted = ex.loadType === 'assisted';
  // Working load = heaviest (or, for assisted, least assisted) load used.
  const lastLoad = assisted ? Math.min(...sets.map((s) => s.weightKg)) : Math.max(...sets.map((s) => s.weightKg));
  const atLoad = sets.filter((s) => s.weightKg === lastLoad);
  const minReps = Math.min(...atLoad.map((s) => s.reps));
  const rirs = atLoad.map((s) => correctedRir(s, targetRir, rirBias));
  const minRir = Math.min(...rirs);
  const avgRir = rirs.reduce((a, b) => a + b, 0) / rirs.length;
  const cap = microCap(ex, slot);
  const lastCap = Math.max(slot.repMax, ...atLoad.map((s) => s.reps)) > slot.repMax ? cap : slot.repMax;
  const allTop = atLoad.every((s) => s.reps >= slot.repMax) && minRir >= targetRir;
  const eff = effectiveLoad(ex, lastLoad, bodyWeightKg);

  // Failed: below rep range at/after failure -> back off 5%.
  if (minReps < slot.repMin && minRir <= 0) {
    const newLoad = assisted ? roundLoad(ex, lastLoad + Math.max(loadStep(ex), eff * 0.05)) : roundLoad(ex, lastLoad * 0.95);
    return {
      loadKg: newLoad,
      targetReps: slot.repMin,
      repCap: slot.repMax,
      note: `${ex.name} ${assisted ? 'more assist' : '−5%'}: last sets fell below ${slot.repMin} reps at failure.`,
      ruleId: 'progression.backoff',
      assessment: false,
    };
  }

  if (allTop) {
    const jump = ex.loadType === 'barbell' ? barbellJump(ex, lastLoad) : loadStep(ex);
    const jumpPct = eff > 0 ? jump / eff : 1;
    const useMicro = ex.loadType !== 'barbell' && !assisted && jumpPct > MICRO_THRESHOLD && minReps < cap;
    if (useMicro) {
      const target = Math.min(cap, minReps + 1);
      return {
        loadKg: lastLoad,
        targetReps: target,
        repCap: cap,
        note: `${ex.name}: micro-progression. Next jump is ${Math.round(jumpPct * 100)}% of the load, so add reps first (aim ${target}, up to ${cap}).`,
        ruleId: 'progression.micro',
        assessment: false,
      };
    }
    const newLoad = assisted ? Math.max(0, lastLoad - jump) : lastLoad + jump;
    return {
      loadKg: newLoad,
      targetReps: slot.repMin,
      repCap: slot.repMax,
      note: assisted
        ? `${ex.name} assist −${fmtKg(jump)}: all sets hit ${slot.repMax} reps at ${targetRir}+ RIR.`
        : `${ex.name} +${fmtKg(jump)}: all sets hit ${Math.max(slot.repMax, minReps >= lastCap ? lastCap : slot.repMax)} reps at ${targetRir}+ RIR.`,
      ruleId: 'progression.double',
      assessment: false,
    };
  }

  // Far too easy (3+ RIR above target, reps in range): re-base from e1RM, capped +10%.
  if (avgRir >= targetRir + 3 && minReps >= slot.repMin) {
    const best = Math.max(...atLoad.map((s) => e1rm(eff, s.reps, correctedRir(s, targetRir, rirBias))));
    const targetReps = slot.repMin;
    const wantEff = Math.min(loadFor(best, targetReps, targetRir), eff * (1 + MAX_SESSION_JUMP));
    let newLoad = assisted ? roundLoad(ex, bodyWeightKg - wantEff) : roundLoad(ex, wantEff);
    if (!assisted && newLoad <= lastLoad) newLoad = lastLoad + loadStep(ex);
    if (assisted && newLoad >= lastLoad) newLoad = Math.max(0, lastLoad - loadStep(ex));
    // Re-check the 10% cap after rounding (round the cap down, but always allow one step).
    if (!assisted) {
      const step = loadStep(ex);
      const capLoad = Math.max(lastLoad + step, Math.floor((lastLoad * (1 + MAX_SESSION_JUMP)) / step) * step);
      newLoad = Math.min(newLoad, capLoad);
    }
    return {
      loadKg: newLoad,
      targetReps,
      repCap: slot.repMax,
      note: `${ex.name} ${assisted ? 'assist ' + fmtKg(newLoad) : 'up to ' + fmtKg(newLoad)}: last sets left ${Math.round(avgRir)} reps in reserve, target is ${targetRir}.`,
      ruleId: 'progression.tooEasy',
      assessment: false,
    };
  }

  const target = Math.min(lastCap, Math.max(slot.repMin, minReps + 1));
  return {
    loadKg: lastLoad,
    targetReps: target,
    repCap: lastCap,
    note: `${ex.name}: same load, aim for ${target} reps on every set.`,
    ruleId: 'progression.hold',
    assessment: false,
  };
}

/** Barbell ramp-up warm-ups (PRD 4.2): empty bar × 10, then 50-60% × 5. */
export function barbellWarmups(workingKg: number): { weightKg: number; reps: number }[] {
  if (workingKg <= 20) return [];
  const second = roundTo(workingKg * 0.55, 2.5);
  const out = [{ weightKg: 20, reps: 10 }];
  if (second > 20) out.push({ weightKg: second, reps: 5 });
  return out;
}
