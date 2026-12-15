import { getExercise, WEEKDAY_NAMES, parse, type PlannedExercise, type ISODate } from '@/engine';

export function kg(v: number | null | undefined): string {
  if (v == null) return '–';
  return `${Number.isInteger(v) ? v : v.toFixed(1)} kg`;
}

export function loadLabel(e: { exerciseId: string; loadKg: number | null }): string {
  const ex = getExercise(e.exerciseId);
  if (ex.loadType === 'bodyweight') return e.loadKg ? `BW + ${kg(e.loadKg)}` : 'Bodyweight';
  if (ex.loadType === 'assisted') return `${kg(e.loadKg)} assist`;
  if (ex.perHand) return `${kg(e.loadKg)} each`;
  return kg(e.loadKg);
}

export function prescriptionLine(e: PlannedExercise): string {
  const ex = getExercise(e.exerciseId);
  const reps = e.repMin === e.repMax ? `${e.repMin}` : `${e.repMin}–${e.repMax}`;
  return `${e.sets} × ${reps}${ex.perSide ? '/side' : ''} · aim ${e.targetReps} · RIR ${e.targetRir} · ${loadLabel(e)}`;
}

export function dayLabel(d: ISODate): string {
  return shortDate(d);
}

export function mmss(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Template superset codes (A4, B2…) mean nothing on screen: number pairs in order instead. */
export function supersetLabel(exercises: { supersetGroup?: string }[], group: string): string {
  const order = [...new Set(exercises.map((e) => e.supersetGroup).filter((g): g is string => !!g))];
  return `Superset ${order.indexOf(group) + 1}`;
}

/** One date style everywhere: "Tue 15 Dec". */
export function shortDate(d: ISODate): string {
  const x = parse(d);
  return `${WEEKDAY_NAMES[x.getUTCDay()]} ${x.getUTCDate()} ${MONTHS[x.getUTCMonth()]}`;
}

/** Without weekday: "15 Dec". */
export function dayMonth(d: ISODate): string {
  const x = parse(d);
  return `${x.getUTCDate()} ${MONTHS[x.getUTCMonth()]}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Tue 15 Dec, 02:00" from an ISO timestamp, in local time. */
export function whenLabel(iso: string): string {
  const d = new Date(iso);
  const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  return `${WEEKDAY_NAMES[x.getUTCDay()]} ${x.getUTCDate()} ${MONTHS[x.getUTCMonth()]}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** "2 h ago", "3 days ago". */
export function agoLabel(iso: string, now: number): string {
  const m = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (m < 2) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 36) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}
