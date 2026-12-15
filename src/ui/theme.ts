/** Dark, high-contrast palette for one-handed gym-floor use (PRD section 3). */
export const C = {
  bg: '#0B0D10',
  card: '#151920',
  cardAlt: '#1D232C',
  border: '#2A313C',
  text: '#F4F6F8',
  muted: '#9AA4B2',
  dim: '#6B7480',
  accent: '#4ADE80',
  accentText: '#04120A',
  blue: '#60A5FA',
  yellow: '#FACC15',
  red: '#F87171',
  orange: '#FB923C',
} as const;

export const S = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;

export const readinessColor = { green: C.accent, yellow: C.yellow, red: C.red } as const;
