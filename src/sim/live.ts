export type LiveStatus = 'waiting' | 'running' | 'done';

export interface LiveRoom {
  id: string;
  modeId: string;
  seed: number;
  code: string;
  hostId: string;
  hostName: string;
  hostScore: number;
  guestId: string | null;
  guestName: string | null;
  guestScore: number;
  status: LiveStatus;
  createdAt: number;
  doneAt: number | null;
}

export interface LiveState {
  v: number;
  rooms: LiveRoom[];
  history: {
    roomId: string;
    modeId: string;
    myScore: number;
    botScore: number;
    won: boolean;
    at: number;
  }[];
}

function h(s: string): number {
  let x = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    x ^= s.charCodeAt(i);
    x = Math.imul(x, 16777619) >>> 0;
  }
  return x >>> 0;
}

export function freshLive(): LiveState {
  return { v: 1, rooms: [], history: [] };
}

export function normalizeLive(raw: unknown): LiveState {
  if (!raw || typeof raw !== 'object') return freshLive();
  const s = raw as Partial<LiveState>;
  if (s.v !== 1) return freshLive();
  return {
    v: 1,
    rooms: Array.isArray(s.rooms) ? s.rooms.slice(-20) : [],
    history: Array.isArray(s.history) ? s.history.slice(-30) : [],
  };
}

export function roomCode(seed: number): string {
  const n = h(`code:${seed}`) % 900000;
  return String(100000 + n);
}

const MODES_LIVE = ['live_endurance', 'live_mirror', 'live_race', 'live_boss', 'live_draft'];

export function isLiveMode(modeId: string): boolean {
  return MODES_LIVE.includes(modeId);
}

export function liveModeIds(): string[] {
  return MODES_LIVE.slice();
}

export function makeRoom(
  modeId: string,
  seed: number,
  hostId: string,
  hostName: string,
  now = Date.now()
): LiveRoom {
  return {
    id: `room_${seed}_${now}`,
    modeId,
    seed,
    code: roomCode(seed),
    hostId,
    hostName,
    hostScore: 0,
    guestId: null,
    guestName: null,
    guestScore: 0,
    status: 'waiting',
    createdAt: now,
    doneAt: null,
  };
}

export function joinRoom(room: LiveRoom, guestId: string, guestName: string): LiveRoom {
  if (room.status !== 'waiting') return room;
  if (room.guestId && room.guestId !== guestId) return room;
  return { ...room, guestId, guestName, status: 'running' };
}

export function recordScore(
  room: LiveRoom,
  side: 'host' | 'guest',
  score: number,
  now = Date.now()
): LiveRoom {
  const next: LiveRoom =
    side === 'host'
      ? { ...room, hostScore: Math.max(0, Math.round(score)) }
      : { ...room, guestScore: Math.max(0, Math.round(score)) };

  const both = next.hostScore > 0 && next.guestScore > 0;
  return { ...next, status: both ? 'done' : 'running', doneAt: both ? now : null };
}

export function winnerOf(room: LiveRoom): 'host' | 'guest' | 'draw' | null {
  if (room.status !== 'done') return null;
  if (room.hostScore === room.guestScore) return 'draw';
  return room.hostScore > room.guestScore ? 'host' : 'guest';
}

export function botNameFor(seed: number): string {
  const names = ['Носитель-02', 'Носитель-07', 'Носитель-14', 'Носитель-23', 'Носитель-41'];
  return names[h(`bot:${seed}`) % names.length]!;
}

export function botTarget(room: LiveRoom): number {
  const base = room.modeId === 'live_race' ? 300 : room.modeId === 'live_boss' ? 420 : 260;
  const k = 0.82 + (h(`tgt:${room.seed}:${room.modeId}`) % 38) / 100;
  return Math.round(base * k);
}

export function botScoreAt(room: LiveRoom, elapsedSec: number, durationSec: number): number {
  const span = Math.max(1, durationSec);
  const t = Math.max(0, Math.min(1, elapsedSec / span));
  const ease = t * t * (3 - 2 * t);
  const curve = ease * 0.72 + t * 0.28;
  return Math.round(botTarget(room) * curve);
}

export function botFinal(room: LiveRoom): number {
  return botTarget(room);
}

export function mySide(room: LiveRoom, playerId: string): 'host' | 'guest' | null {
  if (room.hostId === playerId) return 'host';
  if (room.guestId === playerId) return 'guest';
  return null;
}

export function roomEndsAt(room: LiveRoom, durationSec: number): number {
  return room.createdAt + durationSec * 1000;
}
