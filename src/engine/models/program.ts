import type { DailyCheckIn, ISODate, SessionLog, TunableParams } from '../types';
import { addDays, diffDays, weekStart } from '../dates';

/**
 * Program-week drift logic (PRD 6.3): a program week advances only when at least
 * 2 gym sessions were logged in that calendar week (Mon-Sun). Blocks are
 * `blockAccumulationWeeks` of accumulation followed by one deload week.
 */

export function programWeek(programStart: ISODate, sessions: SessionLog[], today: ISODate): number {
  let w = 1;
  let cursor = weekStart(programStart);
  const current = weekStart(today);
  while (cursor < current) {
    const end = addDays(cursor, 6);
    const n = sessions.filter((s) => s.date >= cursor && s.date <= end && s.date >= programStart).length;
    if (n >= 2) w++;
    cursor = addDays(cursor, 7);
  }
  return w;
}

export function blockPosition(pw: number, params: TunableParams): { block: number; blockWeek: number; isDeload: boolean } {
  const len = params.blockAccumulationWeeks + 1;
  const block = Math.floor((pw - 1) / len) + 1;
  const blockWeek = ((pw - 1) % len) + 1;
  return { block, blockWeek, isDeload: blockWeek === len };
}

/**
 * RIR offset added to template targets. Block 1 eases in (Weeks 1-3 ramp-up);
 * later blocks push closer to failure at the end. Floors: compounds ≥ 1, isolations ≥ 0.
 */
export function rirOffset(block: number, blockWeek: number): number {
  const b1 = [1, 1, 0, 0];
  const later = [1, 0, 0, -1];
  const arr = block === 1 ? b1 : later;
  return arr[Math.min(blockWeek, arr.length) - 1] ?? 0;
}

export function targetRirFor(base: number, kind: 'compound' | 'isolation', offset: number, deload: boolean): number {
  if (deload) return Math.max(3, base);
  const floor = kind === 'compound' ? 1 : 0;
  return Math.max(floor, base + offset);
}

/** Yellow or worse readiness on 4+ of the last 7 days. */
export function poorReadinessDays(checkIns: DailyCheckIn[], today: ISODate): number {
  return checkIns.filter((c) => diffDays(today, c.date) >= 0 && diffDays(today, c.date) < 7 && (c.readiness === 'yellow' || c.readiness === 'red')).length;
}
