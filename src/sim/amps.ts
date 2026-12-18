import raw from '../content/amps.json';
import type { AmpTemplate, LootDrop, WeaponDef } from './types';

const KEY = 'neudalen.amps.v1';

interface LS {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

function ls(): LS | null {
  const g = globalThis as unknown as { localStorage?: LS };
  return g.localStorage ?? null;
}

export const AMP_TPL = raw as unknown as AmpTemplate;

export type AmpLevels = Record<string, { simple: number; special: number }>;

export function loadAmpLevels(): AmpLevels {
  const store = ls();
  const out: AmpLevels = {};
  if (!store) return out;
  try {
    const s = store.getItem(KEY);
    if (!s) return out;
    const p = JSON.parse(s) as unknown;
    if (!p || typeof p !== 'object') return out;
    for (const [k, v] of Object.entries(p as Record<string, unknown>)) {
      if (!v || typeof v !== 'object') continue;
      const rec = v as { simple?: unknown; special?: unknown };
      out[k] = {
        simple: Math.max(0, Math.min(AMP_TPL.simple.levels, Number(rec.simple) || 0)),
        special: Math.max(0, Math.min(AMP_TPL.special.levels, Number(rec.special) || 0)),
      };
    }
  } catch {
    return out;
  }
  return out;
}

export function saveAmpLevels(levels: AmpLevels): void {
  try {
    ls()?.setItem(KEY, JSON.stringify(levels));
  } catch {
    /* канал недоступен */
  }
}

export function ampOf(levels: AmpLevels, weaponId: string): { simple: number; special: number } {
  return levels[weaponId] ?? { simple: 0, special: 0 };
}

export function ampMul(simple: number, special: number): number {
  return 1 + simple * AMP_TPL.simple.dmgStep + special * AMP_TPL.special.dmgStep;
}

export function ampChain(special: number): number {
  return special >= 3 ? AMP_TPL.special.chainStep : 0;
}

export function isMaxed(levels: AmpLevels, weaponId: string): boolean {
  const a = ampOf(levels, weaponId);
  return a.simple >= AMP_TPL.simple.levels && a.special >= AMP_TPL.special.levels;
}

export function chestLoot(
  levels: AmpLevels,
  weapon: WeaponDef,
  rng: () => number,
  fromBoss: boolean
): LootDrop {
  const a = ampOf(levels, weapon.id);

  const canSpecial = a.special < AMP_TPL.special.levels;
  const canSimple = a.simple < AMP_TPL.simple.levels;

  if (canSimple) {
    const next = a.simple + 1;
    levels[weapon.id] = { simple: next, special: a.special };
    saveAmpLevels(levels);
    return {
      kind: 'amp',
      weaponId: weapon.id,
      level: next,
      amount: 0,
      text: `${weapon.name}: простой усилитель ${next}/${AMP_TPL.simple.levels}`,
    };
  }

  if (canSpecial && (fromBoss || rng() < 0.35)) {
    const next = a.special + 1;
    levels[weapon.id] = { simple: a.simple, special: next };
    saveAmpLevels(levels);
    return {
      kind: 'special',
      weaponId: weapon.id,
      level: next,
      amount: 0,
      text: `${weapon.name}: особый усилитель ${next}/${AMP_TPL.special.levels}`,
    };
  }

  const bits = fromBoss ? AMP_TPL.special.fallbackBits : AMP_TPL.simple.fallbackBits;
  return {
    kind: rng() < 0.5 ? 'bits' : 'impulse',
    weaponId: weapon.id,
    level: 0,
    amount: bits,
    text: `лимит достигнут: ${bits} вместо усилителя`,
  };
}

export function validateAmps(): string[] {
  const errs: string[] = [];
  if (AMP_TPL.simple.levels < 1) errs.push('простой усилитель: уровней меньше одного');
  if (AMP_TPL.special.levels < 1) errs.push('особый усилитель: уровней меньше одного');
  if (AMP_TPL.simple.dmgStep <= 0) errs.push('простой усилитель: шаг урона ≤ 0');
  if (AMP_TPL.special.dmgStep <= 0) errs.push('особый усилитель: шаг урона ≤ 0');
  if (AMP_TPL.chest.eliteChance < 0 || AMP_TPL.chest.eliteChance > 1) errs.push('шанс сундука с элиты вне 0…1');
  if (AMP_TPL.chest.bossChance < 0 || AMP_TPL.chest.bossChance > 1) errs.push('шанс сундука с босса вне 0…1');
  return errs;
}
