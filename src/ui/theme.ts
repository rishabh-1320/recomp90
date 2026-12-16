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
  /** Secondary text on glass (labels inside cards). */
  soft: '#C9D2D4',
  /** Light teal for eyebrows and live dots. */
  tealLight: '#99F6E4',
  glass: 'rgba(255,255,255,0.05)',
  glassBorder: 'rgba(255,255,255,0.09)',
  pill: 'rgba(255,255,255,0.07)',
  pillBorder: 'rgba(255,255,255,0.10)',
  track: 'rgba(255,255,255,0.08)',
} as const;

/** v4 backgrounds (CSS gradients, rendered natively by RN 0.88 backgroundImage). */
export const G = {
  screen: 'radial-gradient(70% 30% at 15% -5%, rgba(45,212,191,0.16), transparent 70%), radial-gradient(60% 28% at 95% 0%, rgba(139,124,246,0.16), transparent 70%)',
  hero: 'radial-gradient(80% 70% at 90% 0%, rgba(139,124,246,0.45), transparent 65%), radial-gradient(90% 80% at 0% 100%, rgba(45,212,191,0.42), transparent 65%), linear-gradient(150deg, #12222A, #0B1116)',
  card: 'linear-gradient(180deg, rgba(255,255,255,0.055), rgba(255,255,255,0.025))',
  warn: 'radial-gradient(90% 80% at 0% 100%, rgba(253,164,175,0.30), transparent 65%), linear-gradient(150deg, #241418, #0B1116)',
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
