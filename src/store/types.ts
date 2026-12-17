import type { LotteryState, LotteryTicket } from '../sim/lottery';
import type { ShopState } from '../sim/shop';
import type { WheelState } from '../sim/wheel';

export type Currency = 'bits' | 'keys' | 'impulse';

export interface Wallet {
  bits: number;
  keys: number;
  impulse: number;
}

export interface Player {
  id: string;
  code: string;
  nick: string;
  createdAt: number;
  ending: string | null;
}

export interface ItemInstance {
  id: string;
  defId: string;
  serial: number;
  ownerId: string;
  rolls: Record<string, number | string>;
  seals: number;
  mintedAt: number;
  tradableAfter: number;
}

export interface LedgerEntry {
  id: string;
  cur: Currency;
  delta: number;
  reason: string;
  at: number;
}

export interface RunRecord {
  id: string;
  mode: string;
  seed: number;
  score: number;
  bits: number;
  kills: number;
  level: number;
  seconds: number;
  status: 'won' | 'dead';
  mutator: string | null;
  heroId: string;
  nodeId: string | null;
  bossId: string | null;
  at: number;
}

export interface Progression {
  nodes: string[];
  nodeAt: Record<string, number>;
  cards: string[];
  heroes: string[];
  statuses: string[];
}

export interface CampaignState {
  chapter: number;
  node: number;
  cleared: string[];
  endings: string[];
}

export interface VipState {
  until: number;
  tierId: string | null;
  adFree: boolean;
}

export interface SaveState {
  v: number;
  player: Player;
  wallet: Wallet;
  ledger: LedgerEntry[];
  items: ItemInstance[];
  runs: RunRecord[];
  prog: Progression;
  campaign: CampaignState;
  achieved: string[];
  wheel: WheelState;
  shop: ShopState;
  lottery: LotteryState;
  vip: VipState;
  bossKills: number;
  bossDry: number;
  tickets: LotteryTicket[];
  stats: Record<string, number>;
  createdAt: number;
}
