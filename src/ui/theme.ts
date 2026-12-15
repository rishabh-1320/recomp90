/**
 * v4 "Ink" palette from App v2 design. Dark, high contrast, one-handed use.
 * Semantic roles: green = primary action and success only; blue = information;
 * yellow = warning / resting; red = danger and pain. Selection is neutral (light), not green.
 * Text on cards: text 16:1, muted 8.7:1, dim 5.7:1 (AA). Control borders 4.1:1 (non-text 3:1).
 */
export const C = {
  bg: '#06090B',
  card: '#10161A',
  cardAlt: '#182126',
  border: '#232D32',
  /** Controls (stepper buttons, inputs): 3:1+ against the card. */
  control: '#1E282D',
  controlBorder: '#5C6669',
  text: '#EEF2F3',
  muted: '#9BA6A9',
  dim: '#848F92',
  /** Teal: protein, done, success. */
  accent: '#5EEAD4',
  accentText: '#06090B',
  /** Bone: the one main button per screen. */
  primary: '#F4F7F7',
  primaryText: '#06090B',
  selected: '#EEF2F3',
  selectedText: '#06090B',
  /** Violet: calories, targets. */
  violet: '#A78BFA',
  /** Sky: water, runs, info. */
  blue: '#7DD3FC',
  yellow: '#FCD34D',
  /** Rose: pain, discard, failure. */
  red: '#FDA4AF',
  orange: '#FDBA74',
} as const;

/** Role aliases, so screens say what a colour means. */
export const role = {
  primary: C.primary,
  kcal: C.violet,
  protein: C.accent,
  water: C.blue,
  success: C.accent,
  info: C.blue,
  warn: C.yellow,
  rest: C.yellow,
  danger: C.red,
  plates: C.orange,
} as const;

export const S = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;

export const readinessColor = { green: C.accent, yellow: C.yellow, red: C.red } as const;

/** Fonts loaded in the root layout. Sora for headings and numbers, Inter for text. */
export const F = {
  head: 'Sora_600SemiBold',
  headBold: 'Sora_700Bold',
  body: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semi: 'Inter_600SemiBold',
} as const;
