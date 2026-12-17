import type { spin } from '../sim/wheel';
import type {
  CampaignState, Currency, ItemInstance, RunRecord, SaveState, VipState, Wallet,
} from './types';

export type WheelSpinResult = ReturnType<typeof spin>['result'];

export interface SpinReward {
  type: string;
  amount?: number;
  id?: string;
  hours?: number;
  itemId?: string;
}

export interface SpinOutcome {
  result: WheelSpinResult;
  rewards: SpinReward[];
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
  creditFamilyKills(familyKills: Record<string, number> | undefined): void;
  unlockCard(id: string): boolean;
  unlockHero(id: string): boolean;
  buyNode(id: string, cost: number): boolean;
  refundNode(id: string, amount: number): boolean;
  claimStatus(id: string): boolean;
  claimAchievement(id: string): { type: string; amount?: number; id?: string }[];
  wheelReset(): void;
  wheelSpin(kind: 'free' | 'ad'): SpinOutcome;
  shopBuy(entryId: string): ItemInstance;
  vipBuy(tierId: string): VipState;
  vipActive(): boolean;
  adFree(): boolean;
  ticketAdUsed(): void;
  ticketAdd(): { id: string; number: number; drawId: number; at: number; verified: boolean };
  runTicketTick(): boolean;
  ticketPayout(ticketId: string, amount: number): Wallet;
  lotteryDraw(): {
    number: number;
    five: number;
    four: number;
    three: number;
    payouts: { ticketId: string; tier: number; amount: number }[];
  };
  bossKillDone(bossId: string): ItemInstance | null;
  campaignGet(): CampaignState;
  campaignAdvance(chapter: number, node: number, nodeId: string): CampaignState;
  campaignSetEnding(key: string): boolean;
  campaignReset(): void;
  exportFile(): string;
  importFile(text: string): void;
  reset(): void;
  rollArtifactParams(defId: string): Record<string, number | string>;
}
