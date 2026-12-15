import type { Muscle, SessionLog } from '../types';
import { getExercise, EXERCISES } from '../knowledge/exercises';

/** Weekly hard sets per muscle, crediting indirect work by stimulus fraction. */
export function hardSetsByMuscle(sessions: SessionLog[]): Partial<Record<Muscle, number>> {
  const out: Partial<Record<Muscle, number>> = {};
  for (const s of sessions) {
    for (const set of s.sets) {
      if (set.warmup || set.reps <= 0 || !EXERCISES[set.exerciseId]) continue;
      const ex = getExercise(set.exerciseId);
      for (const [m, f] of Object.entries(ex.stimulus) as [Muscle, number][]) {
        out[m] = (out[m] ?? 0) + f;
      }
    }
  }
  for (const k of Object.keys(out) as Muscle[]) out[k] = Math.round(out[k]! * 10) / 10;
  return out;
}

export function musclesOf(exerciseIds: string[], minStimulus = 0.5): Muscle[] {
  const set = new Set<Muscle>();
  for (const id of exerciseIds) {
    const ex = EXERCISES[id];
    if (!ex) continue;
    for (const [m, f] of Object.entries(ex.stimulus) as [Muscle, number][]) if (f >= minStimulus) set.add(m);
  }
  return [...set];
}
