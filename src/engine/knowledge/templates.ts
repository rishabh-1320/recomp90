import type { TemplateSlot, WorkoutTemplate, TemplateId } from '../types';

/** Full Body A / B / C from the PRD (section 4.3) and Express versions (7.4). */

const s = (
  exerciseId: string,
  sets: number,
  repMin: number,
  repMax: number,
  restSec: number,
  targetRir: number,
  priority: number,
  extra: Partial<TemplateSlot> = {},
): TemplateSlot => ({ exerciseId, sets, repMin, repMax, restSec, targetRir, priority, ...extra });

export const TEMPLATES: Record<TemplateId, WorkoutTemplate> = {
  A: {
    id: 'A',
    name: 'Full Body A',
    focus: 'Heavy push, quads, pull-up strength, side delts, triceps, abs',
    slots: [
      s('bb_bench', 3, 6, 8, 120, 2, 1, { tempo: '3-1-1' }),
      s('bb_squat', 3, 6, 8, 120, 2, 2, { tempo: '3-0-1' }),
      s('assisted_pullup', 4, 6, 8, 90, 1, 1, { tempo: '3-1-1' }),
      s('seated_leg_curl', 3, 10, 12, 60, 1, 4, { tempo: '2-1-1', supersetGroup: 'A4' }),
      s('hanging_leg_raise', 3, 12, 15, 60, 1, 5, { tempo: '2-1-1', supersetGroup: 'A4' }),
      s('cable_lateral', 3, 12, 15, 45, 0, 2, { tempo: '2-0-1', supersetGroup: 'A5' }),
      s('rope_pushdown', 3, 10, 12, 45, 0, 4, { tempo: '2-0-1', supersetGroup: 'A5' }),
    ],
    express: [
      s('bb_bench', 3, 6, 8, 120, 2, 1),
      s('bb_squat', 3, 6, 8, 120, 2, 2),
      s('assisted_pullup', 3, 6, 8, 90, 1, 1),
    ],
  },
  B: {
    id: 'B',
    name: 'Full Body B',
    focus: 'Posterior chain, upper chest, back thickness, shoulders, biceps, calves',
    slots: [
      s('bb_rdl', 3, 6, 8, 120, 2, 1, { tempo: '3-1-1' }),
      s('incline_db_press', 4, 8, 10, 60, 1, 1, { tempo: '3-1-1', supersetGroup: 'B2' }),
      s('cs_db_row', 4, 8, 10, 60, 1, 1, { tempo: '3-1-1', supersetGroup: 'B2' }),
      s('leg_press', 3, 10, 12, 90, 1, 3, { tempo: '3-1-1' }),
      s('seated_db_ohp', 3, 8, 10, 60, 1, 3, { tempo: '2-1-1', supersetGroup: 'B4' }),
      s('incline_db_curl', 3, 10, 12, 60, 1, 4, { tempo: '2-1-1', supersetGroup: 'B4' }),
      s('standing_calf', 3, 12, 15, 60, 0, 5, { tempo: '2-2-1' }),
    ],
    express: [
      s('bb_rdl', 3, 6, 8, 120, 2, 1),
      s('incline_db_press', 3, 8, 10, 60, 1, 1, { supersetGroup: 'B2' }),
      s('cs_db_row', 3, 8, 10, 60, 1, 1, { supersetGroup: 'B2' }),
      s('leg_press', 2, 10, 12, 90, 1, 3),
    ],
  },
  C: {
    id: 'C',
    name: 'Full Body C',
    focus: 'V-taper width, runner-safe legs, arms, weighted abs',
    slots: [
      s('lat_pulldown', 4, 8, 10, 90, 1, 1, { tempo: '3-1-1' }),
      s('bulgarian_split_squat', 3, 10, 10, 90, 2, 2, { tempo: '2-1-1' }),
      s('cable_fly', 3, 12, 15, 60, 0, 3, { tempo: '2-1-1', supersetGroup: 'C3' }),
      s('seated_cable_row', 3, 10, 12, 60, 0, 2, { tempo: '2-1-1', supersetGroup: 'C3' }),
      s('db_lateral', 4, 12, 15, 45, 0, 1, { tempo: '2-0-1', supersetGroup: 'C4' }),
      s('db_hammer_curl', 3, 10, 12, 45, 0, 4, { tempo: '2-0-1', supersetGroup: 'C4' }),
      s('oh_cable_tricep', 3, 10, 12, 45, 0, 4, { tempo: '2-1-1', supersetGroup: 'C5' }),
      s('cable_crunch', 3, 12, 15, 45, 0, 5, { tempo: '2-1-1', supersetGroup: 'C5' }),
    ],
    express: [
      s('lat_pulldown', 3, 8, 10, 90, 1, 1),
      s('bulgarian_split_squat', 3, 8, 10, 90, 2, 2),
      s('db_lateral', 3, 12, 12, 45, 0, 1, { supersetGroup: 'C4' }),
      s('db_hammer_curl', 3, 12, 12, 45, 0, 4, { supersetGroup: 'C4' }),
    ],
  },
};

/** 5-minute desk-job mobility warm-up (PRD 4.2). */
export const GYM_WARMUP = [
  '10 leg swings per side (front and lateral)',
  '10 deep bodyweight squats, 2 s pause',
  '15 band pull-aparts or light face pulls',
  '10 arm circles each way',
  '10 scapular push-ups',
];

/** 3-minute pre-run warm-up (PRD 4.4). */
export const RUN_WARMUP = [
  '10 ankle circles per foot',
  '15 bodyweight calf raises',
  '10 front-to-back leg swings per side',
  '2-minute brisk walk',
];
