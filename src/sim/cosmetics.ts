import raw from '../content/cosmetics.json';

export type CosmeticSlot =
  | 'aura' | 'trail' | 'killfx' | 'spawnfx'
  | 'nameplate' | 'pet' | 'filter' | 'pose';

export type CosmeticRenderer =
  | 'orbit' | 'pulse' | 'embers' | 'halo'
  | 'ribbon' | 'sparkTrail'
  | 'burst' | 'rift'
  | 'plate' | 'drone' | 'screenFilter' | 'pose';

export type CosmeticRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'mythic';

export type CosmeticParams = Record<string, string | number | string[]>;

export interface CosmeticDef {
  id: string;
  name: string;
  slot: CosmeticSlot;
  renderer: CosmeticRenderer;
  rarity: CosmeticRarity;
  tradable: boolean;
  maxSupply: number | null;
  source: string;
  params: CosmeticParams;
  lore: [string, string];
}

export const SLOT_ORDER: CosmeticSlot[] = [
  'aura', 'trail', 'killfx', 'spawnfx', 'nameplate', 'pet', 'filter', 'pose',
];

export const SLOT_LABEL: Record<CosmeticSlot, string> = {
  aura: 'аура',
  trail: 'след',
  killfx: 'эффект удара',
  spawnfx: 'появление',
  nameplate: 'плашка',
  pet: 'питомец',
  filter: 'плёнка',
  pose: 'поза',
};

export const SLOT_HINT: Record<CosmeticSlot, string> = {
  aura: 'окружает носителя всё время',
  trail: 'тянется за движением',
  killfx: 'виден на каждом убийстве',
  spawnfx: 'как мир принимает тебя',
  nameplate: 'рамка ника над героем',
  pet: 'летит по орбите рядом',
  filter: 'меняет картинку всего поля',
  pose: 'витрина в профиле',
};

export const COSMETICS = raw as unknown as CosmeticDef[];
export const COSMETIC_BY_ID = new Map<string, CosmeticDef>(COSMETICS.map((c) => [c.id, c]));

export interface Equipped {
  aura: string | null;
  trail: string | null;
  killfx: string | null;
  spawnfx: string | null;
  nameplate: string | null;
  pet: string | null;
  filter: string | null;
  pose: string | null;
}

export function emptyEquipped(): Equipped {
  return {
    aura: null, trail: null, killfx: null, spawnfx: null,
    nameplate: null, pet: null, filter: null, pose: null,
  };
}

export function bySlot(slot: CosmeticSlot): CosmeticDef[] {
  return COSMETICS.filter((c) => c.slot === slot);
}

export function equippedDef(eq: Equipped, slot: CosmeticSlot): CosmeticDef | null {
  const id = eq[slot];
  if (!id) return null;
  return COSMETIC_BY_ID.get(id) ?? null;
}

export function canEquip(id: string, owned: string[]): { ok: boolean; reason?: string } {
  const def = COSMETIC_BY_ID.get(id);
  if (!def) return { ok: false, reason: 'предмет не найден' };
  if (!owned.includes(id)) return { ok: false, reason: 'экземпляр не в описи' };
  return { ok: true };
}

export function pStr(def: CosmeticDef, key: string, fallback: string): string {
  const v = def.params[key];
  return typeof v === 'string' ? v : fallback;
}

export function pNum(def: CosmeticDef, key: string, fallback: number): number {
  const v = def.params[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

export function pArr(def: CosmeticDef, key: string, fallback: string[]): string[] {
  const v = def.params[key];
  if (Array.isArray(v) && v.length > 0) return v;
  return fallback;
}

export function validateCosmetics(itemIds: Set<string>): string[] {
  const errs: string[] = [];
  const seen = new Set<string>();

  for (const c of COSMETICS) {
    if (seen.has(c.id)) errs.push(`дубль косметики: ${c.id}`);
    seen.add(c.id);
    if (!itemIds.has(c.id)) errs.push(`косметика ${c.id} отсутствует в items.json`);
    if (!SLOT_ORDER.includes(c.slot)) errs.push(`косметика ${c.id}: неизвестный слот ${String(c.slot)}`);
    if (c.lore.length !== 2) errs.push(`косметика ${c.id}: нужно две строки лора`);
    if (c.tradable && c.maxSupply !== null && c.maxSupply < 1) {
      errs.push(`косметика ${c.id}: тираж меньше единицы`);
    }
  }

  for (const slot of SLOT_ORDER) {
    const list = COSMETICS.filter((c) => c.slot === slot);
    if (list.length < 3) errs.push(`слот ${slot}: меньше трёх предметов`);
  }

  return errs;
}
