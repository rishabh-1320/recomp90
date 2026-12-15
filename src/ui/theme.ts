/**
 * Dark, high-contrast palette for one-handed gym-floor use (PRD section 3).
 * Semantic roles: green = primary action and success only; blue = information;
 * yellow = warning / resting; red = danger and pain. Selection is neutral (light), not green.
 * Text on cards: text 16:1, muted 8.7:1, dim 5.7:1 (AA). Control borders 4.1:1 (non-text 3:1).
 */
export const C = {
  bg: '#0B0D10',
  card: '#151920',
  cardAlt: '#1D232C',
  border: '#2A313C',
  /** Controls (stepper buttons, inputs): 3:1+ against the card. */
  control: '#323B48',
  controlBorder: '#707B8A',
  text: '#F4F6F8',
  muted: '#AEB7C3',
  dim: '#8A94A2',
  accent: '#4ADE80',
  accentText: '#04120A',
  selected: '#E2E8F0',
  selectedText: '#0B0D10',
  blue: '#60A5FA',
  yellow: '#FACC15',
  red: '#F87171',
  orange: '#FB923C',
} as const;

/** Role aliases, so screens say what a colour means. */
export const role = {
  primary: C.accent,
  success: C.accent,
  info: C.blue,
  warn: C.yellow,
  rest: C.yellow,
  danger: C.red,
  plates: C.orange,
} as const;

export const S = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;

export const readinessColor = { green: C.accent, yellow: C.yellow, red: C.red } as const;
