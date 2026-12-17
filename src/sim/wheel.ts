import type { WheelDef, WheelSlot } from './types';
import type { Rng } from './rng';

export interface WheelResult {
  slotId: string;
  type: WheelSlot['type'];
  amount: number;
  itemId?: string;
  hours: number;
  pityHit: boolean;
  pityAfter: number;
}

export function wheelEv(wheel: WheelDef): number {
  const total = wheel.slots.reduce((a, s) => a + s.weight, 0);
  if (total <= 0) return 0;
  const sum = wheel.slots.reduce((a, s) => a + s.weight * s.evBits, 0);
  return sum / total;
}

export function wheelEvPercent(wheel: WheelDef, topPackBits: number): number {
  if (topPackBits <= 0) return 0;
  return (wheelEv(wheel) / topPackBits) * 100;
}

export interface WheelState {
  date: string;
  used: number;
  pity: number;
  adUsed: number;
}

export function todayKey(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

export function freshWheel(now = Date.now()): WheelState {
  return { date: todayKey(now), used: 0, pity: 0, adUsed: 0 };
}

export function normalizeWheel(state: WheelState | undefined, now = Date.now()): WheelState {
  if (!state || state.date !== todayKey(now)) return freshWheel(now);
  return { ...state };
}

export function canSpin(state: WheelState, wheel: WheelDef, kind: 'free' | 'ad'): boolean {
  if (state.used >= wheel.dailyCap) return false;
  if (kind === 'ad') return state.adUsed < wheel.adSpins;
  return state.used - state.adUsed < wheel.freeSpins;
}

export function spin(
  wheel: WheelDef,
  state: WheelState,
  kind: 'free' | 'ad',
  rng: Rng
): { result: WheelResult; state: WheelState } {
  if (!canSpin(state, wheel, kind)) {
    throw new Error('E_WHEEL_LIMIT');
  }

  const next: WheelState = { ...state, used: state.used + 1 };
  if (kind === 'ad') next.adUsed = state.adUsed + 1;
  next.pity = state.pity + 1;

  let pityHit = false;
  let slot: WheelSlot | undefined;

  if (next.pity >= wheel.pityAfter) {
    slot = wheel.slots.find((s) => s.id === wheel.pitySlot);
    if (slot) {
      pityHit = true;
      next.pity = 0;
    }
  }

  if (!slot) {
    const total = wheel.slots.reduce((a, s) => a + s.weight, 0);
    let r = rng.f() * total;
    for (const s of wheel.slots) {
      r -= s.weight;
      if (r <= 0) {
        slot = s;
        break;
      }
    }
    if (!slot) slot = wheel.slots[wheel.slots.length - 1];
  }

  const picked = slot!;
  return {
    result: {
      slotId: picked.id,
      type: picked.type,
      amount: picked.amount,
      itemId: picked.itemId,
      hours: picked.hours,
      pityHit,
      pityAfter: Math.max(0, wheel.pityAfter - next.pity),
    },
    state: next,
  };
}

export function wheelChances(wheel: WheelDef): { id: string; pct: number }[] {
  const total = wheel.slots.reduce((a, s) => a + s.weight, 0);
  if (total <= 0) return [];
  return wheel.slots.map((s) => ({ id: s.id, pct: Math.round((s.weight / total) * 10000) / 100 }));
}
