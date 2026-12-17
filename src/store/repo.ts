import type { LotteryTicket } from '../sim/lottery';
import type { WheelResult } from '../sim/wheel';
import type { Reward } from '../sim/types';
import type {
  CampaignState, Currency, ItemInstance, RunRecord, SaveState, VipState, Wallet,
} from './types';

export interface SpinOutcome {
  result: WheelResult;
  rewards: Reward[];
  wallet: Wallet;
}

export interface Repo {
  readonly state: SaveState;
  persist(): void;
  wallet(): Wallet;
  credit(cur: Currency, amount: number, reason: string): Wallet;
  spend(cur: Currency, amount: number, reason: string): Wallet;
  grantItem(defId: string, reason: string, rolls?: Record<string, number | string>): ItemInstance;
  transfer(itemId: string, toOwner: string): ItemInstance;
  addRun(r: RunRecord): void;
  unlockCard(id: string): boolean;
  unlockHero(id: string): boolean;
  buyNode(id: string, cost: number): boolean;
  refundNode(id: string, amount: number): boolean;
  claimStatus(id: string): boolean;
  claimAchievement(id: string): Reward[];
  wheelSpin(kind: 'free' | 'ad'): SpinOutcome;
  wheelReset(): void;
  shopBuy(entryId: string): ItemInstance;
  vipBuy(tierId: string): VipState;
  vipActive(): boolean;
  adFree(): boolean;
  ticketAdd(): LotteryTicket;
  ticketAdUsed(): void;
  runTicketTick(): boolean;
  ticketPayout(ticketId: string, amount: number): Wallet;
  bossKillDone(bossId: string): ItemInstance | null;
  campaignGet(): CampaignState;
  campaignAdvance(chapter: number, node: number, nodeId: string): CampaignState;
  campaignSetEnding(key: string): boolean;
  campaignReset(): void;
  exportFile(): string;
  importFile(text: string): void;
  reset(): void;
}
