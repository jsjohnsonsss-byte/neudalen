export type LotStatus = 'open' | 'sold' | 'expired' | 'cancelled';

export interface Lot {
  id: string;
  sellerId: string;
  sellerName: string;
  itemId: string;
  instanceId: string;
  serial: number;
  seals: number;
  startBits: number;
  buyoutBits: number;
  bidBits: number;
  bidderId: string | null;
  bidderName: string | null;
  status: LotStatus;
  createdAt: number;
  endsAt: number;
  npc: boolean;
}

export interface AuctionState {
  v: number;
  lots: Lot[];
  history: { lotId: string; itemId: string; serial: number; bits: number; at: number; buyer: string }[];
}

const TAX = 0.08;
const MIN_STEP = 0.05;
const ANTI_SNIPE_MS = 60_000;
const TTL = 24 * 3600 * 1000;

export function freshAuction(): AuctionState {
  return { v: 1, lots: [], history: [] };
}

export function normalizeAuction(raw: unknown): AuctionState {
  if (!raw || typeof raw !== 'object') return freshAuction();
  const s = raw as Partial<AuctionState>;
  if (s.v !== 1) return freshAuction();
  return { v: 1, lots: s.lots ?? [], history: s.history ?? [] };
}

export function taxOf(bits: number): number {
  return Math.floor(bits * TAX);
}

export function minNextBid(lot: Lot): number {
  const base = lot.bidBits > 0 ? lot.bidBits : lot.startBits;
  return Math.max(lot.startBits, Math.ceil(base * (1 + MIN_STEP)));
}

export function openLot(
  sellerId: string,
  sellerName: string,
  itemId: string,
  instanceId: string,
  serial: number,
  seals: number,
  startBits: number,
  buyoutBits: number,
  npc = false,
  now = Date.now()
): Lot {
  return {
    id: `lot_${Math.random().toString(36).slice(2, 10)}`,
    sellerId,
    sellerName,
    itemId,
    instanceId,
    serial,
    seals,
    startBits: Math.max(1, Math.round(startBits)),
    buyoutBits: Math.max(2, Math.round(buyoutBits)),
    bidBits: 0,
    bidderId: null,
    bidderName: null,
    status: 'open',
    createdAt: now,
    endsAt: now + TTL,
    npc,
  };
}

export function expired(lot: Lot, now = Date.now()): boolean {
  return lot.status === 'open' && lot.endsAt <= now;
}

export interface BidResult {
  ok: boolean;
  lot: Lot;
  reason?: string;
  refundTo: string | null;
  refundBits: number;
}

export interface BuyoutResult extends BidResult {
  sellerBits: number;
  tax: number;
}

export function placeBid(lot: Lot, bidderId: string, bidderName: string, bits: number, now = Date.now()): BidResult {
  if (lot.status !== 'open') return { ok: false, lot, reason: 'лот закрыт', refundTo: null, refundBits: 0 };
  if (lot.endsAt <= now) return { ok: false, lot, reason: 'время вышло', refundTo: null, refundBits: 0 };
  if (lot.sellerId === bidderId) return { ok: false, lot, reason: 'свой лот', refundTo: null, refundBits: 0 };
  if (lot.bidderId === bidderId) return { ok: false, lot, reason: 'ставка уже твоя', refundTo: null, refundBits: 0 };

  const need = minNextBid(lot);
  if (bits < need) return { ok: false, lot, reason: `минимум ${need}`, refundTo: null, refundBits: 0 };

  const refundTo = lot.bidderId;
  const refundBits = lot.bidBits;
  const endsAt = lot.endsAt - now < ANTI_SNIPE_MS ? now + ANTI_SNIPE_MS : lot.endsAt;

  return {
    ok: true,
    lot: { ...lot, bidBits: bits, bidderId, bidderName, endsAt },
    refundTo,
    refundBits,
  };
}

export interface CloseResult {
  lot: Lot;
  sellerBits: number;
  buyerId: string | null;
  tax: number;
}

export function closeLot(lot: Lot, now = Date.now()): CloseResult {
  if (lot.status === 'sold' && lot.bidderId && lot.bidBits > 0) {
    const tax = taxOf(lot.bidBits);
    return { lot, sellerBits: lot.bidBits - tax, buyerId: lot.bidderId, tax };
  }
  if (lot.status !== 'open' || lot.endsAt > now) {
    return { lot, sellerBits: 0, buyerId: null, tax: 0 };
  }
  if (lot.bidderId && lot.bidBits > 0) {
    const tax = taxOf(lot.bidBits);
    return { lot: { ...lot, status: 'sold' }, sellerBits: lot.bidBits - tax, buyerId: lot.bidderId, tax };
  }
  return { lot: { ...lot, status: 'expired' }, sellerBits: 0, buyerId: null, tax: 0 };
}

export function buyout(lot: Lot, buyerId: string, buyerName: string, now = Date.now()): BuyoutResult {
  if (lot.status !== 'open') {
    return { ok: false, lot, reason: 'лот закрыт', refundTo: null, refundBits: 0, sellerBits: 0, tax: 0 };
  }
  if (lot.sellerId === buyerId) {
    return { ok: false, lot, reason: 'свой лот', refundTo: null, refundBits: 0, sellerBits: 0, tax: 0 };
  }
  const tax = taxOf(lot.buyoutBits);
  return {
    ok: true,
    lot: { ...lot, bidBits: lot.buyoutBits, bidderId: buyerId, bidderName: buyerName, status: 'sold', endsAt: now },
    refundTo: lot.bidderId,
    refundBits: lot.bidBits,
    sellerBits: lot.buyoutBits - tax,
    tax,
  };
}

function h(s: string): number {
  let x = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    x ^= s.charCodeAt(i);
    x = Math.imul(x, 16777619) >>> 0;
  }
  return x >>> 0;
}

const NPC_NAMES = ['Индекс', 'Носитель-14', 'Хроникёр', 'Скупщик', 'Немой Файл'];

export function npcLots(items: { id: string; serial: number; seals: number; tier: string }[], now = Date.now()): Lot[] {
  const out: Lot[] = [];
  const pool = items.filter((i) => i.tier !== 'unique').slice(0, 6);
  pool.forEach((it, idx) => {
    const base = Math.round(400 + Math.pow(idx + 1, 2.2) * 120 + it.seals * 40);
    out.push(
      openLot(
        'npc_legend',
        NPC_NAMES[h(it.id) % NPC_NAMES.length]!,
        it.id,
        `npc_inst_${it.id}_${it.serial}`,
        it.serial,
        it.seals,
        base,
        base * 3,
        true,
        now
      )
    );
  });
  return out;
}

export function npcBidStep(lot: Lot, now = Date.now()): number | null {
  if (!lot.npc || lot.status !== 'open') return null;
  if (now - lot.createdAt < 20_000) return null;
  if (lot.bidBits === 0) return null;
  if (h(`${lot.id}:${lot.bidBits}`) % 100 > 35) return null;
  return minNextBid(lot) + Math.floor(lot.bidBits * 0.05);
}

export function lotRows(state: AuctionState, now = Date.now()): Lot[] {
  return state.lots
    .filter((l) => l.status === 'open' && l.endsAt > now)
    .sort((a, b) => a.endsAt - b.endsAt);
}

export function bySerial(lots: Lot[]): Lot[] {
  return lots.slice().sort((a, b) => a.serial - b.serial);
}
