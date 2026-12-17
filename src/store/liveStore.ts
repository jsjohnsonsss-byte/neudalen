import {
  freshLive, joinRoom, makeRoom, normalizeLive, otherScoreFor, recordScore,
  type LiveRoom, type LiveState,
} from '../sim/live';

const KEY = 'neudalen.live.v1';

interface LS {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

function ls(): LS | null {
  const g = globalThis as unknown as { localStorage?: LS };
  return g.localStorage ?? null;
}

function load(): LiveState {
  const store = ls();
  if (!store) return freshLive();
  try {
    const raw = store.getItem(KEY);
    if (!raw) return freshLive();
    return normalizeLive(JSON.parse(raw) as unknown);
  } catch {
    return freshLive();
  }
}

function save(s: LiveState): void {
  try {
    ls()?.setItem(KEY, JSON.stringify(s));
  } catch {
    /* канал недоступен */
  }
}

export class LiveStore {
  private s: LiveState;

  constructor(state?: LiveState) {
    this.s = state ?? load();
  }

  get state(): LiveState {
    return this.s;
  }

  private commit(next: LiveState): void {
    this.s = next;
    save(next);
  }

  rooms(): LiveRoom[] {
    return this.s.rooms.slice().sort((a, b) => b.createdAt - a.createdAt);
  }

  byId(id: string): LiveRoom | null {
    return this.s.rooms.find((r) => r.id === id) ?? null;
  }

  byCode(code: string): LiveRoom | null {
    const clean = code.trim();
    if (!/^\d{6}$/.test(clean)) return null;
    return this.s.rooms.find((r) => r.code === clean && r.status !== 'done') ?? null;
  }

  create(modeId: string, seed: number, hostId: string, hostName: string): LiveRoom {
    const room = makeRoom(modeId, seed, hostId, hostName);
    this.commit({ ...this.s, rooms: [...this.s.rooms, room].slice(-20) });
    return room;
  }

  join(roomId: string, guestId: string, guestName: string): LiveRoom | null {
    let out: LiveRoom | null = null;
    const rooms = this.s.rooms.map((r) => {
      if (r.id !== roomId) return r;
      out = joinRoom(r, guestId, guestName);
      return out;
    });
    if (out) this.commit({ ...this.s, rooms });
    return out;
  }

  record(roomId: string, side: 'host' | 'guest', score: number): LiveRoom | null {
    let out: LiveRoom | null = null;
    const rooms = this.s.rooms.map((r) => {
      if (r.id !== roomId) return r;
      out = recordScore(r, side, score);
      return out;
    });
    if (out) this.commit({ ...this.s, rooms });
    return out;
  }

  pushHistory(room: LiveRoom, myScore: number, botScore: number, won: boolean): void {
    this.commit({
      ...this.s,
      history: [
        ...this.s.history,
        {
          roomId: room.id,
          modeId: room.modeId,
          myScore,
          botScore,
          won,
          at: Date.now(),
        },
      ].slice(-30),
    });
  }

  clear(): void {
    this.commit(freshLive());
  }
}

void otherScoreFor;
