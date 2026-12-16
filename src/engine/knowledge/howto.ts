import type { Exercise, Muscle, Pattern } from '../types';

/** Plain-language how-to, cues, common mistakes and cautions, by movement pattern. */
export interface HowTo {
  steps: string[];
  cues: string;
  mistakes: { what: string; fix: string }[];
  caution: string;
}

export const MUSCLE_NAME: Record<Muscle, string> = {
  lats: 'Lats',
  upperBack: 'Upper back',
  sideDelts: 'Side shoulders',
  frontDelts: 'Front shoulders',
  rearDelts: 'Rear shoulders',
  chest: 'Chest',
  upperChest: 'Upper chest',
  quads: 'Quads',
  hamstrings: 'Hamstrings',
  glutes: 'Glutes',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Forearms',
  calves: 'Calves',
  abs: 'Core',
  erectors: 'Lower back',
};

export const PATTERN_NAME: Record<Pattern, string> = {
  horizontalPush: 'Chest',
  inclinePush: 'Upper chest',
  verticalPush: 'Shoulders',
  verticalPull: 'Back and arms',
  horizontalPull: 'Back',
  squat: 'Legs and glutes',
  hinge: 'Hamstrings and glutes',
  lunge: 'Legs and glutes',
  legCurl: 'Hamstrings',
  calfRaise: 'Calves',
  lateralRaise: 'Side shoulders',
  fly: 'Chest',
  curl: 'Biceps',
  tricepExt: 'Triceps',
  core: 'Core',
};

const BY_PATTERN: Record<Pattern, HowTo> = {
  squat: {
    steps: ['Bar on upper back, feet shoulder-width, toes slightly out.', 'Breathe in, brace your stomach, sit hips back and down.', 'Go until thighs are parallel. Knees follow your toes.', 'Push the floor away and stand tall.'],
    cues: 'Chest up · knees out · heels down · slow down, strong up',
    mistakes: [
      { what: 'Knees caving in', fix: 'Push knees out over little toes' },
      { what: 'Heels lifting', fix: 'Weight in mid-foot and heel' },
      { what: 'Rounding the back', fix: 'Brace before each rep' },
    ],
    caution: 'Stop if you feel sharp knee or back pain. Use the safety bars set just below your lowest point.',
  },
  hinge: {
    steps: ['Stand tall, bar or dumbbells against your thighs, soft knees.', 'Push your hips back like closing a door behind you.', 'Lower until you feel a strong hamstring stretch, back flat.', 'Squeeze glutes and drive hips forward to stand.'],
    cues: 'Hips back · flat back · bar close to legs · squeeze glutes at the top',
    mistakes: [
      { what: 'Rounding the lower back', fix: 'Stop the rep where your back stays flat' },
      { what: 'Squatting it down', fix: 'Keep shins nearly vertical' },
      { what: 'Bar drifting forward', fix: 'Drag it along your thighs' },
    ],
    caution: 'Stop if you feel sharp lower-back pain. Go lighter rather than lose a flat back.',
  },
  lunge: {
    steps: ['Stand in a long split stance, rear foot on a bench or floor.', 'Lower straight down until the back knee nearly touches.', 'Front knee tracks over the middle toes.', 'Drive through the front heel to stand.'],
    cues: 'Tall chest · straight down · front heel heavy',
    mistakes: [
      { what: 'Front knee caving in', fix: 'Push it out over the toes' },
      { what: 'Bouncing off the bottom', fix: 'Pause one beat down low' },
      { what: 'Stance too short', fix: 'Step longer so the knee stays behind the toes' },
    ],
    caution: 'Use a wall or rack for balance at first. Stop if a knee hurts sharply.',
  },
  horizontalPush: {
    steps: ['Lie flat, eyes under the bar, feet planted.', 'Squeeze shoulder blades back and down.', 'Lower to mid-chest with elbows at about 45°.', 'Press up and slightly back over your shoulders.'],
    cues: 'Shoulder blades pinned · elbows 45° · feet drive · touch, then press',
    mistakes: [
      { what: 'Elbows flared wide', fix: 'Tuck to about 45°' },
      { what: 'Bouncing off the chest', fix: 'Touch lightly, then press' },
      { what: 'Hips lifting', fix: 'Keep glutes on the bench' },
    ],
    caution: 'Use safety bars or a spotter on heavy sets. Stop if the front of a shoulder hurts sharply.',
  },
  inclinePush: {
    steps: ['Set the bench to 30°, sit back, feet planted.', 'Squeeze shoulder blades together.', 'Lower to the top of your chest.', 'Press up until arms are straight.'],
    cues: 'Low incline · blades back · forearms vertical',
    mistakes: [
      { what: 'Bench too steep', fix: '30° is enough' },
      { what: 'Dumbbells drifting wide', fix: 'Keep forearms vertical' },
      { what: 'Short reps', fix: 'Lower until a stretch in the chest' },
    ],
    caution: 'Stop if the front of a shoulder hurts sharply.',
  },
  verticalPush: {
    steps: ['Sit or stand tall, weights at shoulder height.', 'Brace your stomach and squeeze glutes.', 'Press straight up until arms are straight.', 'Lower under control to chin height.'],
    cues: 'Ribs down · press up and slightly back · head through at the top',
    mistakes: [
      { what: 'Arching the lower back', fix: 'Squeeze glutes, ribs down' },
      { what: 'Half reps', fix: 'Lower to chin height' },
      { what: 'Pressing forward', fix: 'Stack the weight over your shoulders' },
    ],
    caution: 'Stop if a shoulder pinches at the top.',
  },
  verticalPull: {
    steps: ['Grip just wider than shoulders, hang with straight arms.', 'Pull shoulder blades down first.', 'Drive elbows down to your pockets until chin passes the bar.', 'Lower slowly to a full hang.'],
    cues: 'Full stretch · elbows to pockets · chest to the bar · slow down',
    mistakes: [
      { what: 'Swinging', fix: 'Squeeze glutes, legs still' },
      { what: 'Half reps', fix: 'Full hang every rep' },
      { what: 'Shrugging', fix: 'Shoulders away from ears' },
    ],
    caution: 'Stop if an elbow or shoulder hurts sharply. More machine help is fine.',
  },
  horizontalPull: {
    steps: ['Chest on the pad or flat back, arms long.', 'Pull shoulder blades back first.', 'Row elbows back past your body.', 'Pause, then lower slowly.'],
    cues: 'Chest on pad · elbows back · squeeze 1 second',
    mistakes: [
      { what: 'Jerking the weight', fix: 'Slow and controlled' },
      { what: 'Shrugging up', fix: 'Pull back, not up' },
      { what: 'Short range', fix: 'Arms fully long at the bottom' },
    ],
    caution: 'Keep the lower back neutral. Stop if it hurts sharply.',
  },
  legCurl: {
    steps: ['Set the pad just above your heels, thigh pad tight.', 'Curl heels toward your glutes.', 'Squeeze for 1 second.', 'Lower slowly, 2 seconds.'],
    cues: 'Hips down · squeeze · slow down',
    mistakes: [
      { what: 'Hips lifting', fix: 'Lock the thigh pad tight' },
      { what: 'Fast lowering', fix: 'Take 2 seconds down' },
      { what: 'Toes pointed', fix: 'Pull toes toward shins' },
    ],
    caution: 'Stop if you feel a sharp pull behind the knee.',
  },
  calfRaise: {
    steps: ['Balls of feet on the edge, heels hanging.', 'Lower heels for a deep stretch.', 'Pause 2 seconds at the bottom.', 'Rise as high as you can.'],
    cues: 'Deep stretch · 2-second pause · tall on toes',
    mistakes: [
      { what: 'Bouncing', fix: 'Pause at the bottom' },
      { what: 'Bending knees', fix: 'Keep legs straight' },
      { what: 'Half reps', fix: 'Full range up and down' },
    ],
    caution: 'Ease in if you run the next day.',
  },
  lateralRaise: {
    steps: ['Stand tall, light weights at your sides.', 'Lean a little forward.', 'Raise arms out to shoulder height, elbows soft.', 'Lower slowly.'],
    cues: 'Lead with elbows · stop at shoulder height · slow down',
    mistakes: [
      { what: 'Swinging', fix: 'Go lighter' },
      { what: 'Shrugging', fix: 'Shoulders down' },
      { what: 'Too high', fix: 'Stop at shoulder height' },
    ],
    caution: 'Stop if a shoulder pinches.',
  },
  fly: {
    steps: ['Arms out wide, slight bend in elbows.', 'Open until you feel a chest stretch.', 'Hug the weight together in an arc.', 'Squeeze, then open slowly.'],
    cues: 'Soft elbows · big arc · squeeze',
    mistakes: [
      { what: 'Bending elbows a lot', fix: 'Fixed soft bend' },
      { what: 'Going too deep', fix: 'Stop at a stretch, not pain' },
      { what: 'Rushing', fix: '2 seconds back' },
    ],
    caution: 'Stop if the front of a shoulder hurts.',
  },
  curl: {
    steps: ['Stand tall, elbows at your sides.', 'Curl the weight up without moving elbows.', 'Squeeze at the top.', 'Lower slowly to straight arms.'],
    cues: 'Elbows still · full range · slow down',
    mistakes: [
      { what: 'Swinging the body', fix: 'Go lighter' },
      { what: 'Elbows drifting forward', fix: 'Pin them to your sides' },
      { what: 'Half reps', fix: 'Straighten fully' },
    ],
    caution: 'Stop if an elbow hurts sharply.',
  },
  tricepExt: {
    steps: ['Elbows fixed at your sides or overhead.', 'Straighten your arms fully.', 'Squeeze for a moment.', 'Return slowly.'],
    cues: 'Elbows fixed · lock out · slow back',
    mistakes: [
      { what: 'Elbows flaring', fix: 'Keep them close' },
      { what: 'Using the body', fix: 'Only forearms move' },
      { what: 'Short lockout', fix: 'Straighten fully' },
    ],
    caution: 'Stop if an elbow hurts sharply.',
  },
  core: {
    steps: ['Brace as if about to be poked in the stomach.', 'Move slowly through the range.', 'Breathe out on the hard part.', 'Keep the lower back in control.'],
    cues: 'Ribs to hips · slow · breathe out',
    mistakes: [
      { what: 'Swinging', fix: 'Slow and controlled' },
      { what: 'Pulling the neck', fix: 'Eyes up, chin tucked' },
      { what: 'Arching the back', fix: 'Tilt pelvis under' },
    ],
    caution: 'Stop if your lower back hurts.',
  },
};

const OVERRIDES: Record<string, Partial<HowTo>> = {
  assisted_pullup: { steps: ['Set the help weight, kneel on the pad, grip wide.', 'Pull shoulder blades down first.', 'Drive elbows down until chin passes the bar.', 'Lower slowly to a full hang.'] },
  bb_rdl: { steps: ['Stand tall, bar at your thighs, soft knees.', 'Push hips back, bar sliding down your thighs.', 'Lower to just below the knees with a flat back.', 'Squeeze glutes and stand tall.'] },
};

export function howTo(ex: Exercise): HowTo {
  return { ...BY_PATTERN[ex.pattern], ...(OVERRIDES[ex.id] ?? {}) };
}

/** Main muscles (stimulus ≥ 0.75) first, then helpers. */
export function musclesWorked(ex: Exercise): { name: string; main: boolean }[] {
  return Object.entries(ex.stimulus)
    .sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))
    .map(([m, v]) => ({ name: MUSCLE_NAME[m as Muscle], main: (v ?? 0) >= 0.75 }));
}
