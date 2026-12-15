/**
 * Consistency and gap model (design doc, model 4).
 * Days since last gym session -> step-back on the first session back.
 */

export interface GapAdjustment {
  level: 'none' | 'short' | 'medium' | 'long' | 'restart';
  loadFactor: number;
  setFactor: number;
  setDelta: number;
  retest: boolean;
  explanation: string;
}

export function gapAdjustment(daysSinceLast: number | null): GapAdjustment {
  if (daysSinceLast == null || daysSinceLast < 7)
    return { level: 'none', loadFactor: 1, setFactor: 1, setDelta: 0, retest: false, explanation: '' };
  if (daysSinceLast < 14)
    return { level: 'short', loadFactor: 1, setFactor: 1, setDelta: -1, retest: false, explanation: `${daysSinceLast} days since last gym session: same weights, 1 fewer set.` };
  if (daysSinceLast < 28)
    return { level: 'medium', loadFactor: 0.9, setFactor: 0.7, setDelta: 0, retest: false, explanation: `${daysSinceLast} days off: weights −10%, volume −30%. Back to full in 2 weeks.` };
  if (daysSinceLast < 56)
    return { level: 'long', loadFactor: 0.8, setFactor: 0.7, setDelta: 0, retest: true, explanation: `${daysSinceLast} days off: weights −20% and a mini re-test with sets of 8.` };
  return { level: 'restart', loadFactor: 0.7, setFactor: 0.6, setDelta: 0, retest: true, explanation: `${daysSinceLast} days off: restart with an assessment week. Old data kept as history.` };
}
