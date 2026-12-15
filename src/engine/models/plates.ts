import { BAR_KG, PLATES_KG } from '../knowledge/defaults';

/** Plates per side for a barbell total (PRD 10.4). Greedy over standard plates. */
export function platesPerSide(totalKg: number, barKg = BAR_KG, plates = PLATES_KG): { plates: number[]; remainderKg: number } {
  let perSide = Math.max(0, (totalKg - barKg) / 2);
  const out: number[] = [];
  for (const p of plates) {
    while (perSide + 1e-9 >= p) {
      out.push(p);
      perSide -= p;
    }
  }
  return { plates: out, remainderKg: Math.round(perSide * 2 * 100) / 100 };
}

export function describePlates(totalKg: number): string {
  if (totalKg <= BAR_KG) return 'Empty bar';
  const { plates, remainderKg } = platesPerSide(totalKg);
  const txt = plates.join(' + ') + ' kg per side';
  return remainderKg > 0 ? `${txt} (${remainderKg} kg short)` : txt;
}

export function roundTo(x: number, step: number): number {
  if (step <= 0) return Math.round(x * 2) / 2;
  return Math.round(x / step) * step;
}
