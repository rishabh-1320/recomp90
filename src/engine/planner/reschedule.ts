import type { DaySlot, ISODate, TemplateId } from '../types';
import { addDays, weekday, weekStart, WEEKDAY_NAMES } from '../dates';

/**
 * Missed-session rescheduler (PRD 7, design tier 3-4 rules).
 * Never two full-body sessions on consecutive days, never on the rest day,
 * never a missed run moved onto a gym day.
 */

export interface RescheduleOption {
  id: 'skip' | 'shift';
  label: string;
  explanation: string;
  /** For shift: date the session moves to (replacing that day's run). */
  toDate?: ISODate;
  recommended: boolean;
}

export function missedGymOptions(args: {
  missedDate: ISODate;
  templateId: TemplateId;
  layout: DaySlot[];
  restDay: number;
  /** Dates in this week with a gym session done or still planned (excluding the missed one). */
  gymDates: ISODate[];
}): RescheduleOption[] {
  const { missedDate, templateId, layout, restDay, gymDates } = args;
  const sunday = addDays(weekStart(missedDate), 6);
  const options: RescheduleOption[] = [
    {
      id: 'skip',
      label: 'Skip and stay on track',
      explanation: `Mark Full Body ${templateId} skipped and keep the rest of the week. 2 of 3 lifts plus your runs keep about 90% of progress.`,
      recommended: true,
    },
  ];
  const gyms = new Set(gymDates);
  for (let d = addDays(missedDate, 1); d <= sunday; d = addDays(d, 1)) {
    const wd = weekday(d);
    const slot = layout[wd];
    if (wd === restDay || slot.kind === 'gym' || slot.kind === 'rest') continue;
    if (slot.kind === 'run' && slot.runType === 'long') continue; // protect the long run
    if (gyms.has(addDays(d, -1)) || gyms.has(addDays(d, 1))) continue;
    options.push({
      id: 'shift',
      label: `Move to ${WEEKDAY_NAMES[wd]}`,
      explanation: `Do Full Body ${templateId} on ${WEEKDAY_NAMES[wd]} morning instead of that day's run. No back-to-back gym days.`,
      toDate: d,
      recommended: false,
    });
    break;
  }
  return options;
}

/** Evening fallback (PRD 7.1): allowed only if finished ≥ 3 h before bed. */
export function eveningFallback(args: { finishHour: number; bedHour: number }): { allowed: boolean; explanation: string } {
  const gap = args.bedHour - args.finishHour;
  if (gap >= 3)
    return {
      allowed: true,
      explanation: 'Evening session is fine. No caffeine after 4 PM (banana and water instead). Tomorrow\'s run turns easy if legs feel heavy.',
    };
  return { allowed: false, explanation: `Only ${gap} h before bed. Sleep matters more; skip today and stay on track.` };
}
