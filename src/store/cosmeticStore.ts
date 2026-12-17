import {
  COSMETIC_BY_ID, SHOWCASE_MAX, SLOT_ORDER, emptyEquipped, normalizeShowcase,
  type CosmeticSlot, type Equipped, type ShowcaseSlot,
} from '../sim/cosmetics';
import { getRepo } from './index';

const KEY = 'neudalen.equipped.v1';

interface LS {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

function ls(): LS | null {
  const g = globalThis as unknown as { localStorage?: LS };
  return g.localStorage ?? null;
}

function normalizeMap(raw: unknown): Equipped {
  const out = emptyEquipped();
  if (!raw || typeof raw !== 'object') return out;
  const src = raw as Record<string, unknown>;
  for (const slot of SLOT_ORDER) {
    const v = src[slot];
    if (typeof v === 'string' && COSMETIC_BY_ID.has(v)) {
      const def = COSMETIC_BY_ID.get(v)!;
      if (def.slot === slot) out[slot] = v;
    }
  }
  return out;
}

export class CosmeticStore {
  private eq: Equipped;
  private show: ShowcaseSlot[];

  constructor(map?: Equipped) {
    if (map) {
      this.eq = normalizeMap(map);
      this.show = [];
      return;
    }
    let loaded: unknown = null;
    try {
      const raw = ls()?.getItem(KEY);
      if (raw) loaded = JSON.parse(raw) as unknown;
    } catch {
      loaded = null;
    }
    this.eq = normalizeMap(loaded);
    const src = loaded && typeof loaded === 'object' ? (loaded as Record<string, unknown>) : {};
    this.show = normalizeShowcase(src['_showcase']);
  }

  private save(): void {
    try {
      ls()?.setItem(KEY, JSON.stringify({ ...this.eq, _showcase: this.show }));
    } catch {
      /* канал недоступен */
    }
  }

  equipped(): Equipped {
    return { ...this.eq };
  }

  owned(): string[] {
    const repo = getRepo();
    const ids = repo.state.items
      .filter((i) => COSMETIC_BY_ID.has(i.defId))
      .map((i) => i.defId);
    return Array.from(new Set(ids));
  }

  owns(id: string): boolean {
    return this.owned().includes(id);
  }

  equip(slot: CosmeticSlot, id: string): { ok: boolean; reason?: string } {
    const def = COSMETIC_BY_ID.get(id);
    if (!def) return { ok: false, reason: 'предмет не найден' };
    if (def.slot !== slot) return { ok: false, reason: 'не тот слот' };
    if (!this.owns(id)) return { ok: false, reason: 'экземпляр не в описи' };
    this.eq = { ...this.eq, [slot]: id };
    this.save();
    return { ok: true };
  }

  unequip(slot: CosmeticSlot): void {
    this.eq = { ...this.eq, [slot]: null };
    this.save();
  }

  clear(): void {
    this.eq = emptyEquipped();
    this.show = [];
    this.save();
  }

  count(): number {
    return SLOT_ORDER.filter((s) => this.eq[s] !== null).length;
  }

  showcase(): ShowcaseSlot[] {
    return this.show.map((s) => ({ ...s }));
  }

  setShowcase(index: number, slot: ShowcaseSlot | null): { ok: boolean; reason?: string } {
    if (index < 0 || index >= SHOWCASE_MAX) return { ok: false, reason: 'нет такого слота' };
    const next = this.show.slice();
    while (next.length < SHOWCASE_MAX) next.push({ kind: 'status', id: '' });

    if (!slot) {
      next[index] = { kind: 'status', id: '' };
      this.show = next.slice(0, SHOWCASE_MAX);
      this.save();
      return { ok: true };
    }

    if (slot.kind === 'cosmetic') {
      const def = COSMETIC_BY_ID.get(slot.id);
      if (!def) return { ok: false, reason: 'предмет не найден' };
      if (!this.owns(slot.id)) return { ok: false, reason: 'экземпляр не в описи' };
      const dup = next.some((s, i) => i !== index && s.kind === 'cosmetic' && s.id === slot.id);
      if (dup) return { ok: false, reason: 'уже стоит в витрине' };
    }

    next[index] = { kind: slot.kind, id: slot.id };
    this.show = next.slice(0, SHOWCASE_MAX);
    this.save();
    return { ok: true };
  }

  showcaseCount(): number {
    return this.show.filter((s) => s.id.length > 0).length;
  }
}
