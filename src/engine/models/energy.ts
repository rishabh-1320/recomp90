import type { DailyCheckIn, ISODate, Profile, TunableParams, WaterEvent } from '../types';
import { addDays, diffDays, parse } from '../dates';

/**
 * Adaptive energy (TDEE) model (design doc, model 1).
 * - Weight trend: EWMA α = 0.1 over daily weights.
 * - Weeks 1-3 are a baseline: no calorie changes from weight data.
 * - 14-day freeze after water-shifting events (creatine start, load jump, carb change, gap return).
 * - Observed burn = mean intake − Δtrend × 7700 / days, over clean days in the last 28.
 * - Blended toward the prior estimate by data quality. Target changes capped at ±150 kcal/week.
 */

export const KCAL_PER_KG = 7700;
export const BASELINE_DAYS = 21;
export const FREEZE_DAYS = 14;
export const MAX_WEEKLY_KCAL_CHANGE = 150;
export const ALPHA = 0.1;

export function ageOn(profile: Profile, today: ISODate): number {
  return parse(today).getUTCFullYear() - profile.birthYear;
}

export function mifflinBmr(profile: Profile, weightKg: number, today: ISODate): number {
  const base = 10 * weightKg + 6.25 * profile.heightCm - 5 * ageOn(profile, today);
  return Math.round(base + (profile.sex === 'male' ? 5 : -161));
}

export interface TrendPoint {
  date: ISODate;
  trend: number;
  raw?: number;
}

/** Daily EWMA trend; days with no weigh-in carry the trend forward. */
export function weightTrend(checkIns: DailyCheckIn[], from: ISODate, to: ISODate, seedKg: number): TrendPoint[] {
  const byDate = new Map<ISODate, number>();
  for (const c of checkIns) if (c.weightKg != null) byDate.set(c.date, c.weightKg);
  const out: TrendPoint[] = [];
  let trend: number | null = null;
  const n = diffDays(to, from);
  for (let i = 0; i <= n; i++) {
    const d = addDays(from, i);
    const w = byDate.get(d);
    if (w != null) trend = trend == null ? w : trend + ALPHA * (w - trend);
    out.push({ date: d, trend: trend ?? seedKg, raw: w });
  }
  return out;
}

export interface EnergyEstimate {
  tdee: number;
  confidence: 'low' | 'medium' | 'high';
  phase: 'baseline' | 'frozen' | 'adaptive';
  trendKg: number;
  weeklyRateKg: number | null;
  targetKcal: number;
  explanation: string;
}

function inFreeze(d: ISODate, events: WaterEvent[]): boolean {
  return events.some((e) => diffDays(d, e.date) >= 0 && diffDays(d, e.date) < FREEZE_DAYS);
}

export function estimateEnergy(args: {
  profile: Profile;
  params: TunableParams;
  checkIns: DailyCheckIn[];
  waterEvents: WaterEvent[];
  today: ISODate;
  prevTargetKcal?: number | null;
}): EnergyEstimate {
  const { profile, params, checkIns, waterEvents, today, prevTargetKcal } = args;
  const start = profile.programStart;
  const trendPts = weightTrend(checkIns, start <= today ? start : today, today, profile.startWeightKg);
  const trendKg = trendPts[trendPts.length - 1]?.trend ?? profile.startWeightKg;
  const prior = params.tdeeKcal ?? Math.round(mifflinBmr(profile, trendKg, today) * profile.activityFactor);
  const deficitFor = (w: number) => Math.round((profile.lossRatePerWeek * w * KCAL_PER_KG) / 7);
  const floor = Math.round(mifflinBmr(profile, trendKg, today) * 1.1);

  const finish = (tdee: number, phase: EnergyEstimate['phase'], confidence: EnergyEstimate['confidence'], rate: number | null, why: string): EnergyEstimate => {
    let target = Math.max(floor, tdee - deficitFor(trendKg));
    if (prevTargetKcal != null) {
      target = Math.max(prevTargetKcal - MAX_WEEKLY_KCAL_CHANGE, Math.min(prevTargetKcal + MAX_WEEKLY_KCAL_CHANGE, target));
    }
    target = Math.round(target / 10) * 10;
    return { tdee: Math.round(tdee), confidence, phase, trendKg, weeklyRateKg: rate, targetKcal: target, explanation: why };
  };

  const daysIn = diffDays(today, start);
  if (daysIn < BASELINE_DAYS) {
    return finish(prior, 'baseline', 'low', null, `Baseline period (day ${Math.max(0, daysIn) + 1} of ${BASELINE_DAYS}): calories stay on the starting estimate while water weight settles.`);
  }
  if (inFreeze(today, waterEvents)) {
    return finish(prior, 'frozen', 'low', null, 'A water-shifting event started in the last 2 weeks, so weight changes are not used for calories yet.');
  }

  // Clean window: last 28 days, after baseline, outside freezes, not sick/travel days.
  const windowStart = [addDays(today, -28), addDays(start, BASELINE_DAYS)].sort().pop()!;
  const fullTrend = weightTrend(checkIns, start, today, profile.startWeightKg);
  const trendAt = new Map(fullTrend.map((p) => [p.date, p.trend]));
  const clean = checkIns.filter(
    (c) =>
      c.date >= windowStart &&
      c.date <= today &&
      !inFreeze(c.date, waterEvents) &&
      !(c.tags ?? []).some((t) => t === 'sick' || t === 'sickBelowNeck' || t === 'travel'),
  );
  const quality = clean.filter((c) => c.intakeKcal != null && c.weightKg != null).length;
  const intakeDays = clean.filter((c) => c.intakeKcal != null);
  const span = diffDays(today, windowStart);
  if (quality < 10 || span < 14 || intakeDays.length < 10) {
    return finish(prior, 'adaptive', 'low', null, `Not enough clean days yet (${quality} of 10 needed with both weight and meals). Keeping the current estimate.`);
  }
  const meanIntake = intakeDays.reduce((a, c) => a + c.intakeKcal!, 0) / intakeDays.length;
  const t0 = trendAt.get(windowStart) ?? trendKg;
  const t1 = trendAt.get(today) ?? trendKg;
  const observed = meanIntake - ((t1 - t0) * KCAL_PER_KG) / span;
  const q = Math.min(1, quality / 21) * 0.6;
  const tdee = prior + q * (observed - prior);
  const rate = ((t1 - t0) / span) * 7;
  const confidence = quality >= 18 ? 'high' : 'medium';
  return finish(tdee, 'adaptive', confidence, rate, `Estimated burn ${Math.round(tdee)} kcal from ${quality} clean days of weight and meals.`);
}
