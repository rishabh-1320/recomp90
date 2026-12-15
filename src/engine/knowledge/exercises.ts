import type { Exercise } from '../types';

/**
 * Exercise library with impact profiles.
 * Values are coaching estimates (starting defaults), not measured constants.
 * Primary exercises and swap tiers come from the PRD swap matrix.
 */

type Def = Omit<Exercise, 'swaps' | 'systemicFatigue' | 'axial' | 'runInterference' | 'skill' | 'increment' | 'startLoad'> &
  Partial<Pick<Exercise, 'swaps' | 'systemicFatigue' | 'axial' | 'runInterference' | 'skill' | 'increment' | 'startLoad'>>;

function ex(d: Def): Exercise {
  const lower = d.region === 'lower';
  const defaultIncrement =
    d.loadType === 'barbell' ? (lower ? 5 : 2.5) : d.loadType === 'dumbbell' ? 2.5 : d.loadType === 'assisted' ? 5 : d.loadType === 'bodyweight' ? 0 : lower ? 5 : 2.5;
  return {
    systemicFatigue: d.kind === 'compound' ? 3 : 1,
    axial: 'low',
    runInterference: lower ? 1 : 0,
    skill: d.kind === 'compound' ? 2 : 1,
    increment: defaultIncrement,
    startLoad: 0,
    swaps: { tier1: [], tier2: [] },
    ...d,
  };
}

const list: Exercise[] = [
  // ---------- Full Body A ----------
  ex({
    id: 'bb_bench', name: 'Barbell Bench Press', pattern: 'horizontalPush', loadType: 'barbell', kind: 'compound', region: 'upper',
    stimulus: { chest: 1, upperChest: 0.5, frontDelts: 0.5, triceps: 0.5 }, systemicFatigue: 3, skill: 3, startLoad: 20,
    swaps: { tier1: ['db_bench', 'machine_chest_press'], tier2: ['floor_db_press', 'pushup'] },
    cue: 'Pin shoulder blades back and down, elbows at 45°, drive feet into floor.',
  }),
  ex({
    id: 'bb_squat', name: 'Barbell Back Squat', pattern: 'squat', loadType: 'barbell', kind: 'compound', region: 'lower',
    stimulus: { quads: 1, glutes: 0.75, erectors: 0.25, abs: 0.25 }, systemicFatigue: 4, axial: 'high', runInterference: 2, skill: 3, startLoad: 20,
    swaps: { tier1: ['hack_squat', 'smith_squat'], tier2: ['goblet_squat'] },
    cue: 'Big belly breath, knees track over toes, hit parallel.',
  }),
  ex({
    id: 'assisted_pullup', name: 'Assisted Pull-Up Machine', pattern: 'verticalPull', loadType: 'assisted', kind: 'compound', region: 'upper',
    stimulus: { lats: 1, upperBack: 0.5, biceps: 0.5, rearDelts: 0.25 }, startLoad: 40,
    swaps: { tier1: ['lat_pulldown_neutral', 'band_pullup'], tier2: ['negative_pullup', 'inverted_row'] },
    cue: 'Full dead-hang stretch, drive elbows down to pockets.',
  }),
  ex({
    id: 'seated_leg_curl', name: 'Seated Leg Curl', pattern: 'legCurl', loadType: 'machine', kind: 'isolation', region: 'lower',
    stimulus: { hamstrings: 1 }, startLoad: 25, increment: 5,
    swaps: { tier1: ['lying_leg_curl'], tier2: ['slider_ham_curl', 'sl_db_rdl'] },
    cue: 'Lock thigh pad tight; protects hamstrings for the next run.',
  }),
  ex({
    id: 'hanging_leg_raise', name: 'Hanging Knee/Leg Raises', pattern: 'core', loadType: 'bodyweight', kind: 'isolation', region: 'core',
    stimulus: { abs: 1, forearms: 0.25 },
    swaps: { tier1: ['captains_chair'], tier2: ['reverse_crunch', 'dead_bug'] },
    cue: 'Curl pelvis toward ribs; builds abs and grip.',
  }),
  ex({
    id: 'cable_lateral', name: 'Cable Lateral Raises', pattern: 'lateralRaise', loadType: 'cable', kind: 'isolation', region: 'upper',
    stimulus: { sideDelts: 1 }, startLoad: 2.5, increment: 2.5, perSide: true,
    swaps: { tier1: ['machine_lateral'], tier2: ['db_lateral'] },
    cue: 'Pulley at wrist height; sweep out without shrugging.',
  }),
  ex({
    id: 'rope_pushdown', name: 'Tricep Rope Pushdowns', pattern: 'tricepExt', loadType: 'cable', kind: 'isolation', region: 'upper',
    stimulus: { triceps: 1 }, startLoad: 15,
    swaps: { tier1: ['vbar_pushdown'], tier2: ['oh_db_tricep', 'bench_dip'] },
    cue: 'Lock elbows to ribs; split rope at bottom.',
  }),
  // ---------- Full Body B ----------
  ex({
    id: 'bb_rdl', name: 'Barbell Romanian Deadlift', pattern: 'hinge', loadType: 'barbell', kind: 'compound', region: 'lower',
    stimulus: { hamstrings: 1, glutes: 0.75, erectors: 0.5, forearms: 0.25 }, systemicFatigue: 4, axial: 'high', runInterference: 2, skill: 3, startLoad: 30,
    swaps: { tier1: ['db_rdl', 'trap_bar_dl'], tier2: ['sl_db_rdl', 'kb_swing'] },
    cue: 'Soft knee lock, push hips back, bar grazes thighs, snap hips forward.',
  }),
  ex({
    id: 'incline_db_press', name: 'Incline Dumbbell Press (30°)', pattern: 'inclinePush', loadType: 'dumbbell', kind: 'compound', region: 'upper',
    stimulus: { upperChest: 1, chest: 0.5, frontDelts: 0.5, triceps: 0.5 }, startLoad: 12.5, perHand: true,
    swaps: { tier1: ['machine_incline_press', 'smith_incline'], tier2: ['feet_elevated_pushup', 'db_bench'] },
    cue: 'Press on back; builds the upper chest shelf.',
  }),
  ex({
    id: 'cs_db_row', name: 'Chest-Supported Dumbbell Row', pattern: 'horizontalPull', loadType: 'dumbbell', kind: 'compound', region: 'upper',
    stimulus: { upperBack: 1, lats: 0.5, rearDelts: 0.5, biceps: 0.5 }, startLoad: 12.5, perHand: true,
    swaps: { tier1: ['machine_row', 'tbar_row'], tier2: ['single_arm_db_row'] },
    cue: 'Flip chest-down on the same bench; squeeze shoulder blades 1 s.',
  }),
  ex({
    id: 'leg_press', name: 'Leg Press', pattern: 'squat', loadType: 'machine', kind: 'compound', region: 'lower',
    stimulus: { quads: 1, glutes: 0.5 }, axial: 'low', runInterference: 2, startLoad: 60, increment: 10,
    swaps: { tier1: ['db_walking_lunge', 'belt_squat'], tier2: ['goblet_split_squat', 'step_up'] },
    cue: 'Feet shoulder-width mid-to-low; deep range without lower back curling off pad.',
  }),
  ex({
    id: 'seated_db_ohp', name: 'Seated Dumbbell Shoulder Press', pattern: 'verticalPush', loadType: 'dumbbell', kind: 'compound', region: 'upper',
    stimulus: { frontDelts: 1, sideDelts: 0.5, triceps: 0.5 }, startLoad: 10, perHand: true,
    swaps: { tier1: ['machine_ohp', 'arnold_press'], tier2: ['sa_db_ohp'] },
    cue: 'Bench one notch below upright; no lower-back arch.',
  }),
  ex({
    id: 'incline_db_curl', name: 'Incline Dumbbell Bicep Curls', pattern: 'curl', loadType: 'dumbbell', kind: 'isolation', region: 'upper',
    stimulus: { biceps: 1 }, startLoad: 7.5, perHand: true,
    swaps: { tier1: ['ez_curl', 'cable_curl'], tier2: ['alt_db_curl'] },
    cue: 'Drop bench to 45°; arms hang behind torso for a deep stretch.',
  }),
  ex({
    id: 'standing_calf', name: 'Standing Calf Raises', pattern: 'calfRaise', loadType: 'machine', kind: 'isolation', region: 'lower',
    stimulus: { calves: 1 }, startLoad: 40, increment: 5, runInterference: 1,
    swaps: { tier1: ['leg_press_calf', 'seated_calf'], tier2: ['sl_calf_raise'] },
    cue: 'Pause 2 full seconds at the bottom stretch; never bounce.',
  }),
  // ---------- Full Body C ----------
  ex({
    id: 'lat_pulldown', name: 'Wide / Neutral-Grip Lat Pulldown', pattern: 'verticalPull', loadType: 'cable', kind: 'compound', region: 'upper',
    stimulus: { lats: 1, upperBack: 0.5, biceps: 0.5, rearDelts: 0.25 }, startLoad: 35, increment: 5,
    swaps: { tier1: ['sa_cable_pulldown', 'assisted_pullup'], tier2: ['db_pullover'] },
    cue: 'Lean back 15°, pull to upper collarbone, control the stretch up.',
  }),
  ex({
    id: 'bulgarian_split_squat', name: 'Bulgarian Split Squats', pattern: 'lunge', loadType: 'dumbbell', kind: 'compound', region: 'lower',
    stimulus: { quads: 1, glutes: 1, hamstrings: 0.25 }, runInterference: 2, startLoad: 5, perHand: true, perSide: true,
    swaps: { tier1: ['db_reverse_lunge'], tier2: ['static_split_squat', 'step_up'] },
    cue: 'Back foot on bench, slight forward lean, drop back knee straight down.',
  }),
  ex({
    id: 'cable_fly', name: 'Cable Chest Flyes', pattern: 'fly', loadType: 'cable', kind: 'isolation', region: 'upper',
    stimulus: { chest: 1, upperChest: 0.5 }, startLoad: 7.5, perSide: false,
    swaps: { tier1: ['pec_deck'], tier2: ['db_fly'] },
    cue: 'Hug-a-tree motion; fixed slight elbow bend.',
  }),
  ex({
    id: 'seated_cable_row', name: 'Seated Cable Row', pattern: 'horizontalPull', loadType: 'cable', kind: 'compound', region: 'upper',
    stimulus: { upperBack: 1, lats: 0.75, biceps: 0.5, rearDelts: 0.5 }, startLoad: 35, increment: 5,
    swaps: { tier1: ['single_arm_db_row', 'machine_row'], tier2: ['bent_over_db_row'] },
    cue: 'Proud chest; pull handle to belly button.',
  }),
  ex({
    id: 'db_lateral', name: 'Dumbbell Lateral Raises', pattern: 'lateralRaise', loadType: 'dumbbell', kind: 'isolation', region: 'upper',
    stimulus: { sideDelts: 1 }, startLoad: 5, perHand: true,
    swaps: { tier1: ['cable_lateral', 'machine_lateral'], tier2: ['band_lateral'] },
    cue: 'Raise 30° forward of the body; lead with elbows.',
  }),
  ex({
    id: 'db_hammer_curl', name: 'Dumbbell Hammer Curls', pattern: 'curl', loadType: 'dumbbell', kind: 'isolation', region: 'upper',
    stimulus: { biceps: 0.75, forearms: 1 }, startLoad: 7.5, perHand: true,
    swaps: { tier1: ['rope_hammer_curl'], tier2: ['cross_body_hammer'] },
    cue: 'Palms facing each other; thickens forearms and brachialis.',
  }),
  ex({
    id: 'oh_cable_tricep', name: 'Overhead Cable Tricep Extension', pattern: 'tricepExt', loadType: 'cable', kind: 'isolation', region: 'upper',
    stimulus: { triceps: 1 }, startLoad: 12.5,
    swaps: { tier1: ['oh_db_tricep'], tier2: ['ez_skullcrusher'] },
    cue: 'Same rope; full stretch behind head.',
  }),
  ex({
    id: 'cable_crunch', name: 'Weighted Cable Crunches', pattern: 'core', loadType: 'cable', kind: 'isolation', region: 'core',
    stimulus: { abs: 1 }, startLoad: 25, increment: 5,
    swaps: { tier1: ['weighted_plank', 'ab_wheel'], tier2: ['decline_situp', 'hollow_hold'] },
    cue: 'Kneel at stack; round ribs toward pelvis, do not just hinge hips.',
  }),

  // ---------- Swap alternatives ----------
  ex({ id: 'db_bench', name: 'Flat Dumbbell Bench Press', pattern: 'horizontalPush', loadType: 'dumbbell', kind: 'compound', region: 'upper', stimulus: { chest: 1, frontDelts: 0.5, triceps: 0.5 }, startLoad: 12.5, perHand: true }),
  ex({ id: 'machine_chest_press', name: 'Machine Chest Press', pattern: 'horizontalPush', loadType: 'machine', kind: 'compound', region: 'upper', stimulus: { chest: 1, frontDelts: 0.5, triceps: 0.5 }, startLoad: 30, increment: 5 }),
  ex({ id: 'floor_db_press', name: 'Floor Dumbbell Press', pattern: 'horizontalPush', loadType: 'dumbbell', kind: 'compound', region: 'upper', stimulus: { chest: 1, triceps: 0.75 }, startLoad: 12.5, perHand: true }),
  ex({ id: 'pushup', name: 'Push-Ups (weighted / deficit)', pattern: 'horizontalPush', loadType: 'bodyweight', kind: 'compound', region: 'upper', stimulus: { chest: 1, triceps: 0.5, frontDelts: 0.5, abs: 0.25 } }),
  ex({ id: 'hack_squat', name: 'Hack Squat', pattern: 'squat', loadType: 'machine', kind: 'compound', region: 'lower', stimulus: { quads: 1, glutes: 0.5 }, runInterference: 2, startLoad: 20, increment: 5 }),
  ex({ id: 'smith_squat', name: 'Smith Machine Squat', pattern: 'squat', loadType: 'machine', kind: 'compound', region: 'lower', stimulus: { quads: 1, glutes: 0.75 }, axial: 'medium', runInterference: 2, startLoad: 20, increment: 5 }),
  ex({ id: 'goblet_squat', name: 'Dumbbell Goblet Squat', pattern: 'squat', loadType: 'dumbbell', kind: 'compound', region: 'lower', stimulus: { quads: 1, glutes: 0.5, abs: 0.25 }, runInterference: 1, startLoad: 15, increment: 2.5 }),
  ex({ id: 'lat_pulldown_neutral', name: 'Neutral-Grip Lat Pulldown', pattern: 'verticalPull', loadType: 'cable', kind: 'compound', region: 'upper', stimulus: { lats: 1, upperBack: 0.5, biceps: 0.5 }, startLoad: 35, increment: 5 }),
  ex({ id: 'band_pullup', name: 'Band-Assisted Pull-Ups', pattern: 'verticalPull', loadType: 'bodyweight', kind: 'compound', region: 'upper', stimulus: { lats: 1, upperBack: 0.5, biceps: 0.5 } }),
  ex({ id: 'negative_pullup', name: 'Eccentric Negative Pull-Ups (5 s)', pattern: 'verticalPull', loadType: 'bodyweight', kind: 'compound', region: 'upper', stimulus: { lats: 1, upperBack: 0.5, biceps: 0.5 } }),
  ex({ id: 'inverted_row', name: 'Inverted Rows', pattern: 'horizontalPull', loadType: 'bodyweight', kind: 'compound', region: 'upper', stimulus: { upperBack: 1, lats: 0.5, biceps: 0.5 } }),
  ex({ id: 'lying_leg_curl', name: 'Lying Leg Curl', pattern: 'legCurl', loadType: 'machine', kind: 'isolation', region: 'lower', stimulus: { hamstrings: 1 }, startLoad: 20, increment: 5 }),
  ex({ id: 'slider_ham_curl', name: 'Slider Hamstring Curls', pattern: 'legCurl', loadType: 'bodyweight', kind: 'isolation', region: 'lower', stimulus: { hamstrings: 1 } }),
  ex({ id: 'sl_db_rdl', name: 'Single-Leg Dumbbell RDL', pattern: 'hinge', loadType: 'dumbbell', kind: 'compound', region: 'lower', stimulus: { hamstrings: 1, glutes: 0.75 }, startLoad: 10, perSide: true }),
  ex({ id: 'captains_chair', name: "Captain's Chair Knee Raises", pattern: 'core', loadType: 'bodyweight', kind: 'isolation', region: 'core', stimulus: { abs: 1 } }),
  ex({ id: 'reverse_crunch', name: 'Lying Reverse Crunches', pattern: 'core', loadType: 'bodyweight', kind: 'isolation', region: 'core', stimulus: { abs: 1 } }),
  ex({ id: 'dead_bug', name: 'Dead Bugs', pattern: 'core', loadType: 'bodyweight', kind: 'isolation', region: 'core', stimulus: { abs: 0.75 } }),
  ex({ id: 'machine_lateral', name: 'Machine Lateral Raise', pattern: 'lateralRaise', loadType: 'machine', kind: 'isolation', region: 'upper', stimulus: { sideDelts: 1 }, startLoad: 10 }),
  ex({ id: 'vbar_pushdown', name: 'V-Bar / Straight-Bar Pushdowns', pattern: 'tricepExt', loadType: 'cable', kind: 'isolation', region: 'upper', stimulus: { triceps: 1 }, startLoad: 15 }),
  ex({ id: 'oh_db_tricep', name: 'Overhead Dumbbell Tricep Extension', pattern: 'tricepExt', loadType: 'dumbbell', kind: 'isolation', region: 'upper', stimulus: { triceps: 1 }, startLoad: 10 }),
  ex({ id: 'bench_dip', name: 'Bench Dips', pattern: 'tricepExt', loadType: 'bodyweight', kind: 'isolation', region: 'upper', stimulus: { triceps: 1, chest: 0.25 } }),
  ex({ id: 'db_rdl', name: 'Dumbbell RDL', pattern: 'hinge', loadType: 'dumbbell', kind: 'compound', region: 'lower', stimulus: { hamstrings: 1, glutes: 0.75, erectors: 0.5 }, axial: 'medium', runInterference: 2, startLoad: 15, perHand: true }),
  ex({ id: 'trap_bar_dl', name: 'Trap Bar Deadlift', pattern: 'hinge', loadType: 'barbell', kind: 'compound', region: 'lower', stimulus: { quads: 0.5, hamstrings: 0.75, glutes: 1, erectors: 0.5 }, systemicFatigue: 4, axial: 'high', runInterference: 2, startLoad: 40 }),
  ex({ id: 'kb_swing', name: 'Heavy Kettlebell Swings', pattern: 'hinge', loadType: 'dumbbell', kind: 'compound', region: 'lower', stimulus: { glutes: 1, hamstrings: 0.75 }, startLoad: 16, increment: 4 }),
  ex({ id: 'machine_incline_press', name: 'Machine Incline Press', pattern: 'inclinePush', loadType: 'machine', kind: 'compound', region: 'upper', stimulus: { upperChest: 1, chest: 0.5, triceps: 0.5 }, startLoad: 25, increment: 5 }),
  ex({ id: 'smith_incline', name: 'Smith Incline Press', pattern: 'inclinePush', loadType: 'machine', kind: 'compound', region: 'upper', stimulus: { upperChest: 1, chest: 0.5, triceps: 0.5 }, startLoad: 20, increment: 5 }),
  ex({ id: 'feet_elevated_pushup', name: 'Feet-Elevated Push-Ups', pattern: 'inclinePush', loadType: 'bodyweight', kind: 'compound', region: 'upper', stimulus: { upperChest: 1, triceps: 0.5 } }),
  ex({ id: 'machine_row', name: 'Machine Chest-Supported Row', pattern: 'horizontalPull', loadType: 'machine', kind: 'compound', region: 'upper', stimulus: { upperBack: 1, lats: 0.5, biceps: 0.5 }, startLoad: 30, increment: 5 }),
  ex({ id: 'tbar_row', name: 'T-Bar Row', pattern: 'horizontalPull', loadType: 'machine', kind: 'compound', region: 'upper', stimulus: { upperBack: 1, lats: 0.75, biceps: 0.5 }, axial: 'medium', startLoad: 20, increment: 5 }),
  ex({ id: 'single_arm_db_row', name: 'Single-Arm Dumbbell Row', pattern: 'horizontalPull', loadType: 'dumbbell', kind: 'compound', region: 'upper', stimulus: { lats: 1, upperBack: 0.75, biceps: 0.5 }, startLoad: 15, perSide: true }),
  ex({ id: 'bent_over_db_row', name: 'Bent-Over Dumbbell Row', pattern: 'horizontalPull', loadType: 'dumbbell', kind: 'compound', region: 'upper', stimulus: { upperBack: 1, lats: 0.75, biceps: 0.5 }, axial: 'medium', startLoad: 12.5, perHand: true }),
  ex({ id: 'db_walking_lunge', name: 'Dumbbell Walking Lunges', pattern: 'lunge', loadType: 'dumbbell', kind: 'compound', region: 'lower', stimulus: { quads: 1, glutes: 1 }, runInterference: 2, startLoad: 7.5, perHand: true, perSide: true }),
  ex({ id: 'belt_squat', name: 'Belt Squat', pattern: 'squat', loadType: 'machine', kind: 'compound', region: 'lower', stimulus: { quads: 1, glutes: 0.75 }, runInterference: 2, startLoad: 30, increment: 5 }),
  ex({ id: 'goblet_split_squat', name: 'Goblet Split Squats', pattern: 'lunge', loadType: 'dumbbell', kind: 'compound', region: 'lower', stimulus: { quads: 1, glutes: 0.75 }, startLoad: 10, perSide: true }),
  ex({ id: 'step_up', name: 'Step-Ups', pattern: 'lunge', loadType: 'dumbbell', kind: 'compound', region: 'lower', stimulus: { quads: 1, glutes: 0.75 }, startLoad: 5, perHand: true, perSide: true }),
  ex({ id: 'machine_ohp', name: 'Machine Shoulder Press', pattern: 'verticalPush', loadType: 'machine', kind: 'compound', region: 'upper', stimulus: { frontDelts: 1, sideDelts: 0.5, triceps: 0.5 }, startLoad: 20, increment: 5 }),
  ex({ id: 'arnold_press', name: 'Arnold Press', pattern: 'verticalPush', loadType: 'dumbbell', kind: 'compound', region: 'upper', stimulus: { frontDelts: 1, sideDelts: 0.5, triceps: 0.5 }, startLoad: 7.5, perHand: true }),
  ex({ id: 'sa_db_ohp', name: 'Standing Single-Arm DB Press', pattern: 'verticalPush', loadType: 'dumbbell', kind: 'compound', region: 'upper', stimulus: { frontDelts: 1, sideDelts: 0.5, abs: 0.25 }, startLoad: 10, perSide: true }),
  ex({ id: 'ez_curl', name: 'EZ-Bar Bicep Curls', pattern: 'curl', loadType: 'barbell', kind: 'isolation', region: 'upper', stimulus: { biceps: 1 }, startLoad: 15, increment: 2.5 }),
  ex({ id: 'cable_curl', name: 'Cable Bicep Curls', pattern: 'curl', loadType: 'cable', kind: 'isolation', region: 'upper', stimulus: { biceps: 1 }, startLoad: 15 }),
  ex({ id: 'alt_db_curl', name: 'Standing Alternating DB Curls', pattern: 'curl', loadType: 'dumbbell', kind: 'isolation', region: 'upper', stimulus: { biceps: 1 }, startLoad: 7.5, perHand: true }),
  ex({ id: 'leg_press_calf', name: 'Leg Press Calf Raises', pattern: 'calfRaise', loadType: 'machine', kind: 'isolation', region: 'lower', stimulus: { calves: 1 }, startLoad: 60, increment: 10 }),
  ex({ id: 'seated_calf', name: 'Seated Calf Raises', pattern: 'calfRaise', loadType: 'machine', kind: 'isolation', region: 'lower', stimulus: { calves: 1 }, startLoad: 20, increment: 5 }),
  ex({ id: 'sl_calf_raise', name: 'Single-Leg Calf Raises on a Step', pattern: 'calfRaise', loadType: 'bodyweight', kind: 'isolation', region: 'lower', stimulus: { calves: 1 }, perSide: true }),
  ex({ id: 'sa_cable_pulldown', name: 'Single-Arm Cable Pulldown', pattern: 'verticalPull', loadType: 'cable', kind: 'compound', region: 'upper', stimulus: { lats: 1, biceps: 0.25 }, startLoad: 15, perSide: true }),
  ex({ id: 'db_pullover', name: 'Dumbbell Pullovers', pattern: 'verticalPull', loadType: 'dumbbell', kind: 'isolation', region: 'upper', stimulus: { lats: 1, chest: 0.25 }, startLoad: 12.5 }),
  ex({ id: 'db_reverse_lunge', name: 'Dumbbell Reverse Lunges', pattern: 'lunge', loadType: 'dumbbell', kind: 'compound', region: 'lower', stimulus: { quads: 1, glutes: 1 }, runInterference: 2, startLoad: 7.5, perHand: true, perSide: true }),
  ex({ id: 'static_split_squat', name: 'Static Split Squats', pattern: 'lunge', loadType: 'dumbbell', kind: 'compound', region: 'lower', stimulus: { quads: 1, glutes: 0.75 }, startLoad: 5, perHand: true, perSide: true }),
  ex({ id: 'pec_deck', name: 'Pec Deck Machine', pattern: 'fly', loadType: 'machine', kind: 'isolation', region: 'upper', stimulus: { chest: 1 }, startLoad: 25, increment: 5 }),
  ex({ id: 'db_fly', name: 'Flat Dumbbell Flyes', pattern: 'fly', loadType: 'dumbbell', kind: 'isolation', region: 'upper', stimulus: { chest: 1 }, startLoad: 7.5, perHand: true }),
  ex({ id: 'band_lateral', name: 'Banded Lateral Raises', pattern: 'lateralRaise', loadType: 'bodyweight', kind: 'isolation', region: 'upper', stimulus: { sideDelts: 1 } }),
  ex({ id: 'rope_hammer_curl', name: 'Rope Cable Hammer Curls', pattern: 'curl', loadType: 'cable', kind: 'isolation', region: 'upper', stimulus: { biceps: 0.75, forearms: 1 }, startLoad: 15 }),
  ex({ id: 'cross_body_hammer', name: 'Cross-Body DB Hammer Curls', pattern: 'curl', loadType: 'dumbbell', kind: 'isolation', region: 'upper', stimulus: { biceps: 0.75, forearms: 1 }, startLoad: 7.5, perHand: true }),
  ex({ id: 'ez_skullcrusher', name: 'EZ-Bar Skullcrushers', pattern: 'tricepExt', loadType: 'barbell', kind: 'isolation', region: 'upper', stimulus: { triceps: 1 }, startLoad: 15, increment: 2.5 }),
  ex({ id: 'weighted_plank', name: 'Weighted Plank (45-60 s)', pattern: 'core', loadType: 'bodyweight', kind: 'isolation', region: 'core', stimulus: { abs: 0.75 } }),
  ex({ id: 'ab_wheel', name: 'Ab Wheel Rollouts', pattern: 'core', loadType: 'bodyweight', kind: 'isolation', region: 'core', stimulus: { abs: 1 } }),
  ex({ id: 'decline_situp', name: 'Weighted Decline Sit-Ups', pattern: 'core', loadType: 'dumbbell', kind: 'isolation', region: 'core', stimulus: { abs: 1 }, startLoad: 5 }),
  ex({ id: 'hollow_hold', name: 'Hollow Body Hold', pattern: 'core', loadType: 'bodyweight', kind: 'isolation', region: 'core', stimulus: { abs: 0.75 } }),
];

export const EXERCISES: Record<string, Exercise> = Object.fromEntries(list.map((e) => [e.id, e]));

export function getExercise(id: string): Exercise {
  const e = EXERCISES[id];
  if (!e) throw new Error(`Unknown exercise: ${id}`);
  return e;
}

export function swapOptions(id: string): { tier1: Exercise[]; tier2: Exercise[] } {
  const e = getExercise(id);
  return {
    tier1: e.swaps.tier1.map(getExercise),
    tier2: e.swaps.tier2.map(getExercise),
  };
}
