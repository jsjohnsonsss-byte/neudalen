import type { CampaignState, Currency, ItemInstance, RunRecord, SaveState, Wallet } from './types';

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
  buyNode(id: string, cost: number): boolean;
  refundNode(id: string, amount: number): boolean;
  claimStatus(id: string): boolean;
  campaignGet(): CampaignState;
  campaignAdvance(chapter: number, node: number, nodeId: string): CampaignState;
  campaignSetEnding(key: string): boolean;
  campaignReset(): void;
  exportFile(): string;
  importFile(text: string): void;
  reset(): void;
}
