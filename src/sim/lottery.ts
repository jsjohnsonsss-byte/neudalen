import type { LotteryDef } from './types';

export interface LotteryTicket {
  id: string;
  number: number;
  drawId: number;
  at: number;
  verified: boolean;
}

export interface LotteryState {
  tickets: LotteryTicket[];
  adsToday: number;
  runsSinceTicket: number;
  date: string;
  week: number;
  drawn: Record<number, boolean>;
}

export function weekOf(now = Date.now()): number {
  return Math.floor(now / (7 * 24 * 3600 * 1000));
}

export function todayOf(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

export function freshLottery(now = Date.now()): LotteryState {
  return {
    tickets: [],
    adsToday: 0,
    runsSinceTicket: 0,
    date: todayOf(now),
    week: weekOf(now),
    drawn: {},
  };
}

export function normalizeLottery(state: LotteryState | undefined, now = Date.now()): LotteryState {
  if (!state) return freshLottery(now);
  const today = todayOf(now);
  const week = weekOf(now);
  const tickets = state.tickets.filter((t) => weekOf(t.at) === week);
  return {
    tickets,
    adsToday: state.date === today ? state.adsToday : 0,
    runsSinceTicket: state.runsSinceTicket ?? 0,
    date: today,
    week,
    drawn: state.drawn ?? {},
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

export function numberFrom(seed: number, def: LotteryDef): number {
  const span = def.maxNumber - def.minNumber + 1;
  return def.minNumber + ((seed >>> 0) % span);
}

export function ticketsToday(state: LotteryState, now = Date.now()): number {
  const today = todayOf(now);
  return state.tickets.filter((t) => todayOf(t.at) === today).length;
}

export function ticketAllowed(state: LotteryState, def: LotteryDef, now = Date.now()): boolean {
  if (ticketsToday(state, now) >= def.dailyCap) return false;
  return state.tickets.length < def.weeklyCap;
}

export function drawNumber(drawId: number): number {
  return 11111 + (h(`draw:${drawId}`) % 88889);
}

export type MatchTier = 0 | 3 | 4 | 5;

export function matches(ticket: number, draw: number): MatchTier {
  const t = String(ticket).padStart(5, '0');
  const d = String(draw).padStart(5, '0');
  let n = 0;
  for (let i = 4; i >= 0; i--) {
    if (t[i] === d[i]) n += 1;
    else break;
  }
  if (n >= 5) return 5;
  if (n === 4) return 4;
  if (n === 3) return 3;
  return 0;
}

export interface Split {
  five: number;
  four: number;
  three: number;
  reserve: number;
}

export function splitPool(pool: number, winners: { five: number; four: number; three: number }, def: LotteryDef): Split {
  const five = winners.five > 0 ? Math.floor((pool * def.splitFive) / winners.five) : 0;
  const four = winners.four > 0 ? Math.floor((pool * def.splitFour) / winners.four) : 0;
  const three = winners.three > 0 ? Math.floor((pool * def.splitThree) / winners.three) : 0;
  const reserve = Math.max(
    0,
    pool - Math.floor(pool * def.splitFive) - Math.floor(pool * def.splitFour) - Math.floor(pool * def.splitThree)
  );
  return { five, four, three, reserve };
}

export interface DrawResult {
  drawId: number;
  number: number;
  five: number;
  four: number;
  three: number;
  payouts: { ticketId: string; tier: MatchTier; amount: number }[];
  split: Split;
}

export function runDraw(
  tickets: LotteryTicket[],
  npcNumbers: number[],
  drawId: number,
  pool: number,
  def: LotteryDef
): DrawResult {
  const number = drawNumber(drawId);
  const all = [
    ...tickets.map((t) => ({ id: t.id, number: t.number })),
    ...npcNumbers.map((n, i) => ({ id: `npc_${drawId}_${i}`, number: n })),
  ];

  let five = 0;
  let four = 0;
  let three = 0;
  const marked: { id: string; tier: MatchTier }[] = [];

  for (const t of all) {
    const m = matches(t.number, number);
    if (m === 5) five += 1;
    else if (m === 4) four += 1;
    else if (m === 3) three += 1;
    if (m !== 0) marked.push({ id: t.id, tier: m });
  }

  const split = splitPool(pool, { five, four, three }, def);
  const payouts = marked
    .filter((m) => !m.id.startsWith('npc_'))
    .map((m) => ({
      ticketId: m.id,
      tier: m.tier,
      amount: m.tier === 5 ? split.five : m.tier === 4 ? split.four : split.three,
    }));

  return { drawId, number, five, four, three, payouts, split };
}

export function npcNumbers(drawId: number, count: number, def: LotteryDef): number[] {
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    out.push(numberFrom(h(`npc:${drawId}:${i}`), def));
  }
  return out;
}

export function odds(def: LotteryDef): { five: number; four: number; three: number } {
  const span = def.maxNumber - def.minNumber + 1;
  return { five: 1 / span, four: 1 / (span / 9), three: 1 / (span / 89) };
}
