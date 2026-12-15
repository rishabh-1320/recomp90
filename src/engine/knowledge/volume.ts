import type { Muscle } from '../types';

export interface MuscleVolumeRange {
  start: number;
  ceiling: number;
  priority: 'high' | 'medium' | 'low';
}

/** Starting weekly hard-set ranges (design doc, "Weekly volume per muscle"). */
export const VOLUME_RANGES: Partial<Record<Muscle, MuscleVolumeRange>> = {
  lats: { start: 10, ceiling: 18, priority: 'high' },
  upperBack: { start: 10, ceiling: 18, priority: 'high' },
  sideDelts: { start: 8, ceiling: 18, priority: 'high' },
  upperChest: { start: 8, ceiling: 16, priority: 'high' },
  chest: { start: 8, ceiling: 16, priority: 'high' },
  quads: { start: 6, ceiling: 12, priority: 'medium' },
  hamstrings: { start: 6, ceiling: 12, priority: 'medium' },
  glutes: { start: 4, ceiling: 12, priority: 'medium' },
  biceps: { start: 6, ceiling: 14, priority: 'medium' },
  triceps: { start: 6, ceiling: 14, priority: 'medium' },
  calves: { start: 6, ceiling: 12, priority: 'low' },
  abs: { start: 6, ceiling: 14, priority: 'medium' },
  rearDelts: { start: 4, ceiling: 12, priority: 'medium' },
};

export const MAINTENANCE_SETS = 6;
