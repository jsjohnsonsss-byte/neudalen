import {
  closeLot, freshAuction, normalizeAuction, npcBidStep, npcLots, openLot,
  placeBid, buyout, taxOf, lotRows, type AuctionState, type Lot,
} from '../sim/auction';

const KEY = 'neudalen.auction.v1';

interface LS {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

function ls(): LS | null {
  const g = globalThis as unknown as { localStorage?: LS };
  return g.localStorage ?? null;
}

function load(): AuctionState {
  const store = ls();
  if (!store) return freshAuction();
  try {
    const raw = store.getItem(KEY);
    if (!raw) return freshAuction();
    return normalizeAuction(JSON.parse(raw) as unknown);
  } catch {
    return freshAuction();
  }
}

function save(s: AuctionState): void {
  try {
    ls()?.setItem(KEY, JSON.stringify(s));
  } catch {
    /* канал недоступен */
  }
}

export class AuctionStore {
  private s: AuctionState;

  constructor(state?: AuctionState) {
    this.s = state ?? load();
  }

  get state(): AuctionState {
    return this.s;
  }

  private commit(next: AuctionState): void {
    this.s = next;
    save(next);
  }

  ensureNpc(items: { id: string; serial: number; seals: number; tier: string }[]): void {
    if (this.s.lots.some((l) => l.npc && l.status === 'open')) return;
    const lots = [...this.s.lots, ...npcLots(items)];
    this.commit({ ...this.s, lots });
  }

  openRows(): Lot[] {
    return lotRows(this.s, Date.now());
  }

  myLots(playerId: string): Lot[] {
    return this.s.lots.filter((l) => l.sellerId === playerId);
  }

  sell(
    sellerId: string,
    sellerName: string,
    itemId: string,
    instanceId: string,
    serial: number,
    seals: number,
    startBits: number,
    buyoutBits: number
  ): Lot {
    const lot = openLot(sellerId, sellerName, itemId, instanceId, serial, seals, startBits, buyoutBits);
    this.commit({ ...this.s, lots: [...this.s.lots, lot] });
    return lot;
  }

  cancel(lotId: string, playerId: string): boolean {
    let ok = false;
    const lots = this.s.lots.map((l) => {
      if (l.id !== lotId || l.sellerId !== playerId || l.status !== 'open') return l;
      if (l.bidBits > 0) return l;
      ok = true;
      return { ...l, status: 'cancelled' as const };
    });
    if (ok) this.commit({ ...this.s, lots });
    return ok;
  }

  bid(lotId: string, bidderId: string, bidderName: string, bits: number): { ok: boolean; reason?: string; refund: number } {
    const lot = this.s.lots.find((l) => l.id === lotId);
    if (!lot) return { ok: false, reason: 'лот не найден', refund: 0 };
    const res = placeBid(lot, bidderId, bidderName, bits);
    if (!res.ok) return { ok: false, reason: res.reason, refund: 0 };
    const lots = this.s.lots.map((l) => (l.id === lotId ? res.lot : l));
    this.commit({ ...this.s, lots });
    return { ok: true, refund: res.refundBits };
  }

  buy(lotId: string, buyerId: string, buyerName: string): { ok: boolean; reason?: string; refund: number; seller: string; price: number } {
    const lot = this.s.lots.find((l) => l.id === lotId);
    if (!lot) return { ok: false, reason: 'лот не найден', refund: 0, seller: '', price: 0 };
    const res = buyout(lot, buyerId, buyerName);
    if (!res.ok) return { ok: false, reason: res.reason, refund: 0, seller: '', price: 0 };
    const lots = this.s.lots.map((l) => (l.id === lotId ? res.lot : l));
    this.commit({
      ...this.s,
      lots,
      history: [
        ...this.s.history,
        { lotId, itemId: lot.itemId, serial: lot.serial, bits: lot.buyoutBits, at: Date.now(), buyer: buyerId },
      ],
    });
    return { ok: true, refund: res.refundBits, seller: lot.sellerId, price: lot.buyoutBits };
  }

  settle(now = Date.now()): { lotId: string; seller: string; bits: number; buyer: string | null; tax: number }[] {
    const out: { lotId: string; seller: string; bits: number; buyer: string | null; tax: number }[] = [];
    const lots = this.s.lots.map((l) => {
      if (l.status !== 'open' || l.endsAt > now) return l;
      const res = closeLot(l, now);
      if (res.sellerBits > 0 || res.buyerId) {
        out.push({ lotId: l.id, seller: l.sellerId, bits: res.sellerBits, buyer: res.buyerId, tax: res.tax });
      }
      return res.lot;
    });
    if (out.length > 0) this.commit({ ...this.s, lots });
    return out;
  }

  tickNpc(): boolean {
    let changed = false;
    const now = Date.now();
    const lots = this.s.lots.map((l) => {
      const step = npcBidStep(l, now);
      if (step === null) return l;
      changed = true;
      return { ...l, bidBits: step, bidderId: 'npc_legend', bidderName: 'Легенда Архива' };
    });
    if (changed) this.commit({ ...this.s, lots });
    return changed;
  }

  history() {
    return this.s.history.slice(-50).reverse();
  }

  taxRate(): number {
    return taxOf(1000) / 1000;
  }
}
