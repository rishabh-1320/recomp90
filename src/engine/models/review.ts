import type { DailyCheckIn, ISODate, Measurement, Profile } from '../types';
import { addDays, diffDays } from '../dates';
import { bodyCompSignal, type BodyCompReading } from './bodycomp';
import { weightTrend, BASELINE_DAYS } from './energy';

/**
 * 4-week nutrition review (PRD 8.5 + design body-composition signal).
 * Combines weight-trend, waist and strength rates. Calorie cuts need ≥ 80% meal adherence;
 * otherwise the engine suggests easier swaps first.
 */

export interface NutritionReview {
  ready: boolean;
  weightPctPerWeek: number | null;
  waistCmPerWeek: number | null;
  strengthPctPerWeek: number | null;
  adherence: number | null;
  signal: BodyCompReading | null;
  kcalChange: number;
  ruleId: string;
  explanation: string;
}

function slope(points: { x: number; y: number }[]): number {
  const n = points.length;
  const mx = points.reduce((a, p) => a + p.x, 0) / n;
  const my = points.reduce((a, p) => a + p.y, 0) / n;
  const num = points.reduce((a, p) => a + (p.x - mx) * (p.y - my), 0);
  const den = points.reduce((a, p) => a + (p.x - mx) ** 2, 0);
  return den === 0 ? 0 : num / den;
}

export function mealAdherence(checkIns: DailyCheckIn[], today: ISODate, days = 14): number | null {
  const vals = checkIns.filter((c) => c.mealAdherence != null && diffDays(today, c.date) >= 0 && diffDays(today, c.date) < days).map((c) => c.mealAdherence!);
  return vals.length >= 4 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}

export function nutritionReview(args: {
  profile: Profile;
  checkIns: DailyCheckIn[];
  measurements: Measurement[];
  liftPoints: { date: ISODate; e1rm: number }[][];
  today: ISODate;
}): NutritionReview {
  const { profile, checkIns, measurements, liftPoints, today } = args;
  const adherence = mealAdherence(checkIns, today);
  const empty: NutritionReview = {
    ready: false,
    weightPctPerWeek: null,
    waistCmPerWeek: null,
    strengthPctPerWeek: null,
    adherence,
    signal: null,
    kcalChange: 0,
    ruleId: 'nutrition.review',
    explanation: '',
  };
  const since = diffDays(today, profile.programStart);
  if (since < BASELINE_DAYS + 14) return { ...empty, explanation: 'Body composition review starts after the 3-week baseline plus 2 weeks of data.' };

  const from = addDays(today, -28);
  const trend = weightTrend(checkIns, profile.programStart, today, profile.startWeightKg);
  const t0 = trend.find((p) => p.date === from)?.trend;
  const t1 = trend[trend.length - 1]?.trend;
  const weighIns = checkIns.filter((c) => c.weightKg != null && c.date >= from).length;
  const weightPctPerWeek = t0 && t1 && weighIns >= 8 ? (((t1 - t0) / t0) * 100) / 4 : null;

  const waistPts = measurements.filter((m) => m.waistCm != null && m.date >= addDays(today, -35)).map((m) => ({ x: diffDays(m.date, from), y: m.waistCm! }));
  const waistSpan = waistPts.length ? Math.max(...waistPts.map((p) => p.x)) - Math.min(...waistPts.map((p) => p.x)) : 0;
  const waistCmPerWeek = waistPts.length >= 2 && waistSpan >= 14 ? slope(waistPts) * 7 : null;

  const rates: number[] = [];
  for (const pts of liftPoints) {
    const w = pts.filter((p) => p.date >= from);
    if (w.length < 3) continue;
    const s = slope(w.map((p) => ({ x: diffDays(p.date, from), y: p.e1rm })));
    const mean = w.reduce((a, p) => a + p.e1rm, 0) / w.length;
    rates.push(((s * 7) / mean) * 100);
  }
  const strengthPctPerWeek = rates.length ? rates.reduce((a, b) => a + b, 0) / rates.length : null;

  if (weightPctPerWeek == null || waistCmPerWeek == null || strengthPctPerWeek == null) {
    const missing = [weightPctPerWeek == null && 'weigh-ins (8+ in 4 weeks)', waistCmPerWeek == null && 'waist (2+ readings 2 weeks apart)', strengthPctPerWeek == null && 'lifts (3+ sessions)']
      .filter(Boolean)
      .join(', ');
    return { ...empty, weightPctPerWeek, waistCmPerWeek, strengthPctPerWeek, explanation: `Body composition review needs more data: ${missing}.` };
  }

  const signal = bodyCompSignal({ weightPctPerWeek, waistCmPerWeek, strengthPctPerWeek });
  const base = { ...empty, ready: true, weightPctPerWeek, waistCmPerWeek, strengthPctPerWeek, signal };
  if (signal.kcalChange < 0) {
    if (adherence == null) return { ...base, ruleId: 'nutrition.stallNoData', explanation: `${signal.reading}. Log meals for a week before any calorie cut.` };
    if (adherence < 0.8)
      return { ...base, ruleId: 'nutrition.lowAdherenceStall', explanation: `${signal.reading}, but meals were on plan ${Math.round(adherence * 100)}% of the time. No calorie change; try easier swaps first.` };
    return { ...base, kcalChange: signal.kcalChange, ruleId: 'nutrition.stall', explanation: `${signal.reading}: −150 kcal from carbs and fats. Protein stays the same.` };
  }
  if (signal.kcalChange > 0) return { ...base, kcalChange: signal.kcalChange, ruleId: 'nutrition.tooFast', explanation: `${signal.reading}: +150 kcal, mostly carbs around training.` };
  return { ...base, explanation: `${signal.reading}. Keep the plan.` };
}
