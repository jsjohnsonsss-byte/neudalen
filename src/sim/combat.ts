export interface HitInput {
  dmg: number;
  critChance: number;
  critMul: number;
  armor: number;
  elementMul: number;
}

export interface HitResult {
  amount: number;
  crit: boolean;
}

export const CRIT_MUL = 1.6;

export function computeHit(i: HitInput, roll: number): HitResult {
  const crit = roll < i.critChance;
  const raw = i.dmg * i.elementMul * (crit ? i.critMul : 1) * (1 - i.armor);
  return { amount: Math.max(1, Math.round(raw)), crit };
}

export function tierWeight(t: string): number {
  if (t === 'miniboss') return 40;
  if (t === 'elite') return 12;
  if (t === 'normal') return 3;
  return 1;
}
