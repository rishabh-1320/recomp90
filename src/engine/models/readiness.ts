import type { DailyCheckIn, Muscle, Readiness, ReadinessInputs, ISODate } from '../types';
import { diffDays } from '../dates';

/**
 * Readiness score 0-100 (design doc, model 3).
 * Weights: sleep 25, rating+energy 25, target-muscle soreness 20, load ratio 15, resting HR 15.
 * Missing inputs drop out and the remaining weights are re-normalised.
 */

export interface ReadinessResult {
  score: number;
  color: Readiness;
  confidence: 'low' | 'medium' | 'high';
  reasons: string[];
}

const RATING_SCORE: Record<Readiness, number> = { green: 90, yellow: 55, red: 20 };

export function colorFor(score: number): Readiness {
  if (score >= 70) return 'green';
  if (score >= 45) return 'yellow';
  return 'red';
}

export function readinessScore(args: {
  inputs: ReadinessInputs;
  targetMuscles: Muscle[];
  normalSleepH: number;
  loadRatio: number | null;
  baselineRhr: number | null;
}): ReadinessResult {
  const { inputs, targetMuscles, normalSleepH, loadRatio, baselineRhr } = args;
  const parts: { w: number; v: number }[] = [];
  const reasons: string[] = [];

  if (inputs.sleepHours != null) {
    const ratio = inputs.sleepHours / Math.max(5, normalSleepH);
    const v = Math.max(0, Math.min(100, 100 - (1 - ratio) * 250));
    parts.push({ w: 25, v });
    if (inputs.sleepHours < 6) reasons.push(`Short sleep (${inputs.sleepHours} h).`);
  }

  if (inputs.rating || inputs.energy != null) {
    const r = inputs.rating ? RATING_SCORE[inputs.rating] : null;
    const e = inputs.energy != null ? ((inputs.energy - 1) / 4) * 100 : null;
    const v = r != null && e != null ? (r + e) / 2 : (r ?? e)!;
    parts.push({ w: 25, v });
    if (inputs.rating === 'red') reasons.push('You rated yourself Red.');
  }

  if (inputs.soreness && targetMuscles.length) {
    const vals = targetMuscles.map((m) => inputs.soreness?.[m] ?? 0);
    const worst = Math.max(...vals);
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    const v = Math.max(0, 100 - worst * 25 - avg * 15);
    parts.push({ w: 20, v });
    if (worst >= 2) reasons.push('Target muscles are sore.');
  }

  if (loadRatio != null) {
    const v = loadRatio <= 1.3 ? 100 : loadRatio >= 1.8 ? 0 : 100 - ((loadRatio - 1.3) / 0.5) * 100;
    parts.push({ w: 15, v });
    if (loadRatio > 1.3) reasons.push(`Training load jumped (ratio ${loadRatio.toFixed(2)}).`);
  }

  if (inputs.restingHr != null && baselineRhr != null) {
    const delta = inputs.restingHr - baselineRhr;
    const v = Math.max(0, Math.min(100, 100 - Math.max(0, delta) * 12));
    parts.push({ w: 15, v });
    if (delta >= 7) reasons.push(`Resting HR ${delta} bpm above normal.`);
  }

  if (!parts.length) return { score: 75, color: 'green', confidence: 'low', reasons: ['No check-in data; assuming normal.'] };

  const wsum = parts.reduce((a, p) => a + p.w, 0);
  let score = Math.round(parts.reduce((a, p) => a + p.w * p.v, 0) / wsum);
  // An explicit self-rating caps the result: a Red day is never scored Green.
  if (inputs.rating === 'red') score = Math.min(score, 44);
  if (inputs.rating === 'yellow') score = Math.min(score, 69);
  const confidence = wsum >= 65 ? 'high' : wsum >= 40 ? 'medium' : 'low';
  return { score, color: colorFor(score), confidence, reasons };
}

/** Average sleep over the last 14 days of check-ins; default 7.5 h. */
export function normalSleep(checkIns: DailyCheckIn[], today: ISODate): number {
  const vals = checkIns
    .filter((c) => c.sleepHours != null && diffDays(today, c.date) > 0 && diffDays(today, c.date) <= 14)
    .map((c) => c.sleepHours!);
  return vals.length >= 3 ? vals.reduce((a, b) => a + b, 0) / vals.length : 7.5;
}

export function baselineRhr(checkIns: DailyCheckIn[], today: ISODate): number | null {
  const vals = checkIns
    .filter((c) => c.restingHr != null && diffDays(today, c.date) > 2 && diffDays(today, c.date) <= 30)
    .map((c) => c.restingHr!);
  if (vals.length < 5) return null;
  vals.sort((a, b) => a - b);
  return vals[Math.floor(vals.length / 2)];
}

/** Sleep debt: < 6 h on 3 of the last 5 nights. */
export function sleepDebt(checkIns: DailyCheckIn[], today: ISODate): boolean {
  const last5 = checkIns.filter((c) => c.sleepHours != null && diffDays(today, c.date) >= 0 && diffDays(today, c.date) < 5);
  return last5.filter((c) => c.sleepHours! < 6).length >= 3;
}
