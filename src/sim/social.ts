export type OfferStatus = 'open' | 'accepted' | 'declined' | 'expired' | 'cancelled';

export interface Offer {
  id: string;
  fromId: string;
  fromName: string;
  toId: string | null;
  give: string[];
  want: string[];
  status: OfferStatus;
  createdAt: number;
  expiresAt: number;
  npc: boolean;
}

export type MailKind = 'system' | 'dm' | 'clan' | 'reward' | 'return';

export interface MailItem {
  id: string;
  fromId: string | null;
  fromName: string;
  toId: string;
  kind: MailKind;
  subject: string;
  body: string;
  attachments: string[];
  bits: number;
  claimed: boolean;
  createdAt: number;
  expiresAt: number;
}

export interface ClanMember {
  id: string;
  name: string;
  role: 'leader' | 'officer' | 'member';
  contribution: number;
  npc: boolean;
}

export interface Clan {
  id: string;
  name: string;
  tag: string;
  leaderId: string;
  members: ClanMember[];
  weeklyScore: number;
  weekId: number;
  bankBits: number;
  npc: boolean;
  maxMembers: number;
}

export interface SocialState {
  v: number;
  offers: Offer[];
  mail: MailItem[];
  clanId: string | null;
  clans: Clan[];
  blocked: string[];
  dmsLeft: number;
  dmDate: string;
  reports: Record<string, number>;
}

const TTL_OFFER = 72 * 3600 * 1000;
const TTL_MAIL = 30 * 24 * 3600 * 1000;

export function weekOf(now = Date.now()): number {
  return Math.floor(now / (7 * 24 * 3600 * 1000));
}

function today(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

export function freshSocial(now = Date.now()): SocialState {
  return {
    v: 1,
    offers: [],
    mail: [],
    clanId: null,
    clans: [],
    blocked: [],
    dmsLeft: 20,
    dmDate: today(now),
    reports: {},
  };
}

export function normalizeSocial(raw: unknown, now = Date.now()): SocialState {
  if (!raw || typeof raw !== 'object') return freshSocial(now);
  const s = raw as Partial<SocialState>;
  if (s.v !== 1) return freshSocial(now);
  const tt = today(now);
  return {
    v: 1,
    offers: (s.offers ?? []).filter((o) => o.status !== 'open' || o.expiresAt > now),
    mail: (s.mail ?? []).filter((m) => m.expiresAt > now).slice(-200),
    clanId: s.clanId ?? null,
    clans: s.clans ?? [],
    blocked: s.blocked ?? [],
    dmsLeft: s.dmDate === tt ? s.dmsLeft ?? 20 : 20,
    dmDate: tt,
    reports: s.reports ?? {},
  };
}

export function makeOffer(
  fromId: string,
  fromName: string,
  give: string[],
  want: string[],
  toId: string | null,
  now = Date.now()
): Offer {
  return {
    id: `offer_${Math.random().toString(36).slice(2, 10)}`,
    fromId,
    fromName,
    toId,
    give: give.slice(0, 5),
    want: want.slice(0, 5),
    status: 'open',
    createdAt: now,
    expiresAt: now + TTL_OFFER,
    npc: false,
  };
}

export function offerValid(o: Offer, now = Date.now()): boolean {
  return o.status === 'open' && o.expiresAt > now;
}

export function pairExists(offers: Offer[], fromId: string, toId: string | null): boolean {
  return offers.some((o) => offerValid(o) && o.fromId === fromId && o.toId === toId);
}

export function mailOf(state: SocialState, toId: string): MailItem[] {
  return state.mail.filter((m) => m.toId === toId).sort((a, b) => b.createdAt - a.createdAt);
}

export function unclaimed(state: SocialState, toId: string): number {
  return state.mail.filter((m) => m.toId === toId && !m.claimed).length;
}

export function makeMail(
  toId: string,
  kind: MailKind,
  subject: string,
  body: string,
  opts?: { fromId?: string; fromName?: string; bits?: number; attachments?: string[] },
  now = Date.now()
): MailItem {
  return {
    id: `mail_${Math.random().toString(36).slice(2, 10)}`,
    fromId: opts?.fromId ?? null,
    fromName: opts?.fromName ?? 'система',
    toId,
    kind,
    subject: subject.slice(0, 40),
    body: body.slice(0, 600),
    attachments: (opts?.attachments ?? []).slice(0, 5),
    bits: opts?.bits ?? 0,
    claimed: false,
    createdAt: now,
    expiresAt: now + TTL_MAIL,
  };
}

export const NPC_CLAN_NAME = 'Смотрители Архива';
export const NPC_CLAN_TAG = 'ARCH';

export function npcClan(now = Date.now()): Clan {
  const names = [
    'Индекс', 'Сторож', 'Писарь', 'Немой Файл', 'Ретро', 'Археолог',
    'Мысль', 'Хвост', 'Легаси', 'Депрекейт', 'Задача', 'Семафор',
  ];
  return {
    id: 'clan_npc',
    name: NPC_CLAN_NAME,
    tag: NPC_CLAN_TAG,
    leaderId: 'npc_leader',
    members: names.map((n, i) => ({
      id: `npc_${i}`,
      name: n,
      role: i === 0 ? 'leader' : i < 3 ? 'officer' : 'member',
      contribution: 4000 - i * 210,
      npc: true,
    })),
    weeklyScore: 812000,
    weekId: weekOf(now),
    bankBits: 42000,
    npc: true,
    maxMembers: 30,
  };
}

export function ensureNpcClan(state: SocialState, now = Date.now()): SocialState {
  if (state.clans.some((c) => c.npc)) return state;
  return { ...state, clans: [...state.clans, npcClan(now)] };
}

export function clanOf(state: SocialState, playerId: string): Clan | null {
  if (!state.clanId) return null;
  return state.clans.find((c) => c.id === state.clanId) ?? null;
}

export function inClan(state: SocialState, playerId: string): boolean {
  const c = clanOf(state, playerId);
  if (!c) return false;
  return c.members.some((m) => m.id === playerId);
}

export function clanFeedLine(clan: Clan, playerName: string, action: string): MailItem {
  return makeMail(clan.id, 'clan', `${playerName}: ${action}`, 'Запись в ленте клана.', {
    fromName: playerName,
  });
}

export interface LiveRoom {
  id: string;
  modeId: string;
  seed: number;
  hostId: string;
  hostName: string;
  guestId: string | null;
  guestName: string | null;
  status: 'waiting' | 'ready' | 'running' | 'done';
  hostScore: number;
  guestScore: number;
  createdAt: number;
  code: string;
}

export function makeRoom(modeId: string, seed: number, hostId: string, hostName: string, now = Date.now()): LiveRoom {
  const code = Math.abs((seed ^ now) % 1_0000_00).toString().padStart(6, '0');
  return {
    id: `room_${seed}_${now}`,
    modeId,
    seed,
    hostId,
    hostName,
    guestId: null,
    guestName: null,
    status: 'waiting',
    hostScore: 0,
    guestScore: 0,
    createdAt: now,
    code,
  };
}

export function roomJoin(room: LiveRoom, guestId: string, guestName: string): LiveRoom {
  if (room.guestId || room.status !== 'waiting') return room;
  return { ...room, guestId, guestName, status: 'ready' };
}

export function roomResult(room: LiveRoom, side: 'host' | 'guest', score: number): LiveRoom {
  const next = side === 'host' ? { ...room, hostScore: score } : { ...room, guestScore: score };
  const both = next.hostScore > 0 && next.guestScore > 0;
  return { ...next, status: both ? 'done' : 'running' };
}

export function roomWinner(room: LiveRoom): 'host' | 'guest' | 'draw' | null {
  if (room.status !== 'done') return null;
  if (room.hostScore === room.guestScore) return 'draw';
  return room.hostScore > room.guestScore ? 'host' : 'guest';
}

export function botGhost(seed: number, modeId: string, refScore: number): { score: number; name: string } {
  const names = ['Носитель-02', 'Носитель-07', 'Носитель-14', 'Носитель-23', 'Носитель-41'];
  const n = Math.abs(Math.floor(Math.sin(seed) * 10000));
  const score = Math.max(20, Math.round(refScore * (0.75 + (n % 50) / 100)));
  return { score, name: names[n % names.length]! };
}
