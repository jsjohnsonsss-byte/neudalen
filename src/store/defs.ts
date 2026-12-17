import itemJson from '../content/items.json';
import type { Rarity } from '../sim/types';

export interface ItemDef {
  id: string;
  name: string;
  rarity: Rarity;
  slot: string;
  maxSupply: number | null;
  tradable: boolean;
}

export const ITEM_DEFS = itemJson as unknown as ItemDef[];
export const ITEM_BY_ID = new Map<string, ItemDef>(ITEM_DEFS.map((d) => [d.id, d]));

export function isOnePerPlayer(def: ItemDef): boolean {
  return def.rarity === 'epic' || def.rarity === 'mythic' || def.rarity === 'unique';
}
