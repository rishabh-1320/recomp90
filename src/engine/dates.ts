import type { ISODate, Weekday } from './types';

/** Pure calendar-date helpers on YYYY-MM-DD strings (UTC math, no time zones). */

export function parse(d: ISODate): Date {
  const [y, m, day] = d.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, day));
}

export function fmt(d: Date): ISODate {
  return d.toISOString().slice(0, 10);
}

export function addDays(d: ISODate, n: number): ISODate {
  const x = parse(d);
  x.setUTCDate(x.getUTCDate() + n);
  return fmt(x);
}

export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((parse(a).getTime() - parse(b).getTime()) / 86_400_000);
}

export function weekday(d: ISODate): Weekday {
  return parse(d).getUTCDay() as Weekday;
}

/** Monday of the week containing d (weeks run Monday-Sunday). */
export function weekStart(d: ISODate): ISODate {
  const wd = weekday(d);
  const back = (wd + 6) % 7;
  return addDays(d, -back);
}

export function toLocalISO(date: Date): ISODate {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
