import {
  ensureNpcClan, freshSocial, makeMail, makeOffer, normalizeSocial, npcClan,
  type Clan, type LiveRoom, type MailItem, type Offer, type SocialState,
} from '../sim/social';
import { makeRoom, roomJoin, roomResult } from '../sim/social';

const KEY = 'neudalen.social.v1';

interface LS {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

function ls(): LS | null {
  const g = globalThis as unknown as { localStorage?: LS };
  return g.localStorage ?? null;
}

function load(): SocialState {
  const store = ls();
  if (!store) return freshSocial();
  try {
    const raw = store.getItem(KEY);
    if (!raw) return freshSocial();
    return ensureNpcClan(normalizeSocial(JSON.parse(raw) as unknown));
  } catch {
    return ensureNpcClan(freshSocial());
  }
}

function save(s: SocialState): void {
  try {
    ls()?.setItem(KEY, JSON.stringify(s));
  } catch {
    /* канал недоступен */
  }
}

export class SocialStore {
  private s: SocialState;

  constructor(state?: SocialState) {
    this.s = state ?? load();
  }

  get state(): SocialState {
    return this.s;
  }

  private commit(next: SocialState): void {
    this.s = next;
    save(next);
  }

  offersOpen(): Offer[] {
    return this.s.offers.filter((o) => o.status === 'open');
  }

  offerMake(fromId: string, fromName: string, give: string[], want: string[], toId: string | null): Offer {
    const o = makeOffer(fromId, fromName, give, want, toId);
    this.commit({ ...this.s, offers: [...this.s.offers, o] });
    return o;
  }

  offerStatus(id: string, status: Offer['status']): boolean {
    let done = false;
    const offers = this.s.offers.map((o) => {
      if (o.id !== id) return o;
      done = true;
      return { ...o, status };
    });
    if (done) this.commit({ ...this.s, offers });
    return done;
  }

  offerById(id: string): Offer | null {
    return this.s.offers.find((o) => o.id === id) ?? null;
  }

  mailList(toId: string): MailItem[] {
    return this.s.mail.filter((m) => m.toId === toId).sort((a, b) => b.createdAt - a.createdAt);
  }

  mailAdd(toId: string, kind: MailItem['kind'], subject: string, body: string, opts?: { fromId?: string; fromName?: string; bits?: number; attachments?: string[] }): MailItem {
    const m = makeMail(toId, kind, subject, body, opts);
    this.commit({ ...this.s, mail: [...this.s.mail, m].slice(-200) });
    return m;
  }

  mailClaim(id: string): MailItem | null {
    let found: MailItem | null = null;
    const mail = this.s.mail.map((m) => {
      if (m.id !== id || m.claimed) return m;
      found = { ...m, claimed: true };
      return found;
    });
    if (found) this.commit({ ...this.s, mail: mail as MailItem[] });
    return found;
  }

  unclaimedCount(toId: string): number {
    return this.s.mail.filter((m) => m.toId === toId && !m.claimed).length;
  }

  clans(): Clan[] {
    return this.s.clans;
  }

  clanJoin(clanId: string, playerId: string, playerName: string): boolean {
    const clans = this.s.clans.map((c) => {
      if (c.id !== clanId) return c;
      if (c.members.length >= c.maxMembers) return c;
      if (c.members.some((m) => m.id === playerId)) return c;
      return {
        ...c,
        members: [...c.members, { id: playerId, name: playerName, role: 'member' as const, contribution: 0, npc: false }],
      };
    });
    this.commit({ ...this.s, clans, clanId });
    return true;
  }

  clanLeave(playerId: string): boolean {
    const clans = this.s.clans.map((c) => ({
      ...c,
      members: c.members.filter((m) => m.id !== playerId),
    }));
    this.commit({ ...this.s, clans, clanId: null });
    return true;
  }

  clanDeposit(playerId: string, bits: number): boolean {
    const clans = this.s.clans.map((c) => {
      if (!c.members.some((m) => m.id === playerId)) return c;
      return {
        ...c,
        bankBits: c.bankBits + bits,
        weeklyScore: c.weeklyScore + bits * 2,
        members: c.members.map((m) =>
          m.id === playerId ? { ...m, contribution: m.contribution + bits } : m
        ),
      };
    });
    this.commit({ ...this.s, clans });
    return true;
  }

  clanOf(playerId: string): Clan | null {
    if (!this.s.clanId) return null;
    return this.s.clans.find((c) => c.id === this.s.clanId) ?? null;
  }

  block(id: string): void {
    if (this.s.blocked.includes(id)) return;
    this.commit({ ...this.s, blocked: [...this.s.blocked, id] });
  }

  report(id: string): number {
    const n = (this.s.reports[id] ?? 0) + 1;
    this.commit({ ...this.s, reports: { ...this.s.reports, [id]: n } });
    return n;
  }

  reset(): void {
    this.commit(ensureNpcClan(freshSocial()));
  }

  rooms: LiveRoom[] = [];

  roomCreate(modeId: string, seed: number, hostId: string, hostName: string): LiveRoom {
    const room = makeRoom(modeId, seed, hostId, hostName);
    this.rooms = [...this.rooms, room];
    return room;
  }

  roomJoin(id: string, guestId: string, guestName: string): LiveRoom | null {
    let out: LiveRoom | null = null;
    this.rooms = this.rooms.map((r) => {
      if (r.id !== id) return r;
      out = roomJoin(r, guestId, guestName);
      return out;
    });
    return out;
  }

  roomScore(id: string, side: 'host' | 'guest', score: number): LiveRoom | null {
    let out: LiveRoom | null = null;
    this.rooms = this.rooms.map((r) => {
      if (r.id !== id) return out = r;
      out = roomResult(r, side, score);
      return out;
    });
    return out;
  }

  roomById(id: string): LiveRoom | null {
    return this.rooms.find((r) => r.id === id) ?? null;
  }

  npcClanGet(): Clan {
    return this.s.clans.find((c) => c.npc) ?? npcClan();
  }
}
