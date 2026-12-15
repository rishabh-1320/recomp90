/**
 * Body composition signal (design doc, model 6): combine 4-week weight, waist and strength trends.
 * Rates are % of body weight per week (weight), cm per week (waist), % per week (strength).
 */

export type Dir = 'down' | 'flat' | 'up';

export interface BodyCompReading {
  reading: string;
  action: 'keep' | 'addKcal' | 'cutKcal' | 'monitor';
  kcalChange: number;
}

export function dir(rate: number, flatBand: number): Dir {
  if (rate > flatBand) return 'up';
  if (rate < -flatBand) return 'down';
  return 'flat';
}

export function bodyCompSignal(args: { weightPctPerWeek: number; waistCmPerWeek: number; strengthPctPerWeek: number }): BodyCompReading {
  const w = args.weightPctPerWeek;
  const waist = dir(args.waistCmPerWeek, 0.1);
  const str = dir(args.strengthPctPerWeek, 0.25);
  if (w < -1 && waist === 'down' && str === 'down') return { reading: 'Losing too fast, muscle at risk', action: 'addKcal', kcalChange: 150 };
  if (w <= -0.3 && w >= -1 && waist === 'down' && str !== 'down') return { reading: 'Recomp on track', action: 'keep', kcalChange: 0 };
  const wd = dir(w, 0.15);
  if (wd === 'flat' && waist === 'down' && str === 'up') return { reading: 'Recomp: fat down, muscle up', action: 'keep', kcalChange: 0 };
  if (wd === 'flat' && waist === 'flat' && str === 'flat') return { reading: 'Stalled', action: 'cutKcal', kcalChange: -150 };
  if (wd === 'up' && waist === 'up') return { reading: 'Gaining both fat and muscle', action: 'cutKcal', kcalChange: -150 };
  if (wd === 'up' && waist === 'flat' && str === 'up') return { reading: 'Lean gain likely', action: 'monitor', kcalChange: 0 };
  return { reading: 'Mixed signals', action: 'monitor', kcalChange: 0 };
}
