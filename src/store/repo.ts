import type {
  CampaignState, Currency, ItemInstance, LotteryDraw, LotteryState, LotteryTicket,
  RunRecord, SaveState, VipState, Wallet, WheelState,
} from './types';

export interface WheelSpinResult {
  slotId: string;
  type: string;
  amount: number;
  itemId: string | null;
  pityHit: boolean;
}

export interface WheelSpin {
  result: WheelSpinResult;
  state: WheelState;
}

export interface LotteryResult {
  number: number;
  matched: number;
  payouts: { ticket: number; tier: number; bits: number }[];
  state: LotteryState;
}

export interface AchievementReward {
  type: string;
  amount?: number;
  id?: string;
}

export interface Repo {
  readonly state: SaveState;

  persist(): void;

  wallet(): Wallet;
  credit(cur: Currency, amount: number, reason: string): Wallet;
  spend(cur: Currency, amount: number, reason: string): Wallet;

  grantItem(defId: string, reason: string): ItemInstance;
  transfer(itemId: string, toOwner: string): ItemInstance;

  addRun(r: RunRecord): void;

  unlockCard(id: string): boolean;
  unlockHero(id: string): boolean;
  claimStatus(id: string): boolean;

  buyNode(id: string, cost: number): boolean;
  refundNode(id: string, amount: number): boolean;

  claimAchievement(id: string): AchievementReward[];

  wheelSpin(kind: 'free' | 'ad'): WheelSpin;
  wheelReset(): WheelState;

  ticketAdUsed(): number;
  ticketAdd(): LotteryTicket;
  lotteryDraw(now?: number): LotteryResult;

  vipBuy(tierId: string): VipState;
  vipActive(now?: number): boolean;

  bossKillDone(bossId: string): ItemInstance | null;

  campaignGet(): CampaignState;
  campaignAdvance(chapter: number, node: number, nodeId: string): CampaignState;
  campaignSetEnding(key: string): boolean;
  campaignReset(): void;

  exportFile(): string;
  importFile(text: string): void;
  reset(): void;

  /** служебное: полная замена состояния из копии */
  replaceState(next: SaveState): void;
}
