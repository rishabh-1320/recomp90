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
  const x = parse(d);
  return `${WEEKDAY_NAMES[x.getUTCDay()]} ${x.getUTCDate()}/${x.getUTCMonth() + 1}`;
}

export function mmss(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
