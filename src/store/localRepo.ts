import { freshSave, loadSave, writeSave } from './db';
import { formatCode, fingerprint, RepoError, toB64, fromB64, uuid } from './code';
import { ITEM_BY_ID, isOnePerPlayer } from './defs';
import { SAVE_VERSION } from '../version';
import type { Repo } from './repo';
import type { CampaignState, Currency, ItemInstance, RunRecord, SaveState, Wallet } from './types';

const IMPULSE_REASONS = ['run', 'achievement', 'dailySeed', 'treeReward', 'season', 'manual'];
const LEDGER_CAP = 500;

export class LocalRepo implements Repo {
  private s: SaveState;

  constructor(state?: SaveState) {
    this.s = state ?? loadSave();
  }

  get state(): SaveState {
    return this.s;
  }

  persist(): void {
    if (!writeSave(this.s)) throw new RepoError('E_STORAGE', 'канал хранения переполнен');
  }

  private copy(): SaveState {
    return structuredClone(this.s);
  }

  private commit(draft: SaveState): void {
    this.s = draft;
    this.persist();
  }

  private push(draft: SaveState, cur: Currency, delta: number, reason: string): void {
    draft.ledger.push({ id: uuid(), cur, delta, reason, at: Date.now() });
    if (draft.ledger.length > LEDGER_CAP) draft.ledger = draft.ledger.slice(-LEDGER_CAP);
  }

  wallet(): Wallet {
    return { ...this.s.wallet };
  }

  credit(cur: Currency, amount: number, reason: string): Wallet {
    if (!Number.isFinite(amount) || amount < 0) throw new RepoError('E_AMOUNT', 'некорректное начисление');
    if (cur === 'impulse' && !IMPULSE_REASONS.includes(reason)) {
      throw new RepoError('E_IMPULSE', `импульсы не выдаются из источника: ${reason}`);
    }
    const d = this.copy();
    d.wallet[cur] = d.wallet[cur] + amount;
    this.push(d, cur, amount, reason);
    this.commit(d);
    return { ...d.wallet };
  }

  spend(cur: Currency, amount: number, reason: string): Wallet {
    if (!Number.isFinite(amount) || amount <= 0) throw new RepoError('E_AMOUNT', 'некорректное списание');
    if (this.s.wallet[cur] < amount) {
      throw new RepoError('E_BALANCE', `не хватает: ${this.s.wallet[cur]} из ${amount}`);
    }
    const d = this.copy();
    d.wallet[cur] = d.wallet[cur] - amount;
    this.push(d, cur, -amount, reason);
    this.commit(d);
    return { ...d.wallet };
  }

  grantItem(defId: string, reason: string): ItemInstance {
    const def = ITEM_BY_ID.get(defId);
    if (!def) throw new RepoError('E_NODEF', `нет в описи: ${defId}`);

    const d = this.copy();
    const same = d.items.filter((i) => i.defId === defId);
    if (def.maxSupply !== null && same.length >= def.maxSupply) {
      throw new RepoError('E_SUPPLY', `тираж исчерпан: ${def.name}`);
    }
    if (isOnePerPlayer(def) && same.some((i) => i.ownerId === d.player.id)) {
      throw new RepoError('E_OWNED', `экземпляр уже в описи: ${def.name}`);
    }

    const serials = same.map((i) => i.serial);
    let serial = 1;
    while (serials.includes(serial)) serial += 1;

    const inst: ItemInstance = {
      id: uuid(),
      defId,
      serial,
      ownerId: d.player.id,
      rolls: {},
      seals: 0,
      mintedAt: Date.now(),
      tradableAfter: Date.now() + 72 * 3600 * 1000,
    };
    d.items.push(inst);
    d.stats[`items.minted.${defId}`] = (d.stats[`items.minted.${defId}`] ?? 0) + 1;
    void reason;
    this.commit(d);
    return inst;
  }

  transfer(itemId: string, toOwner: string): ItemInstance {
    const d = this.copy();
    const inst = d.items.find((i) => i.id === itemId);
    if (!inst) throw new RepoError('E_ITEM', 'экземпляр не найден');
    if (Date.now() < inst.tradableAfter) throw new RepoError('E_LOCKED', 'передача ещё закрыта');
    const def = ITEM_BY_ID.get(inst.defId);
    if (def && !def.tradable) throw new RepoError('E_NOTRADE', 'экземпляр не передаётся');
    if (def && isOnePerPlayer(def) && d.items.some((i) => i.defId === inst.defId && i.ownerId === toOwner)) {
      throw new RepoError('E_OWNED', 'у получателя уже есть такой экземпляр');
    }
    inst.ownerId = toOwner;
    inst.seals += 1;
    this.commit(d);
    return { ...inst };
  }

  addRun(r: RunRecord): void {
    const d = this.copy();
    d.runs.push(r);
    if (d.runs.length > 200) d.runs = d.runs.slice(-200);
    d.stats['runs.total'] = (d.stats['runs.total'] ?? 0) + 1;
    d.stats[`runs.${r.mode}`] = (d.stats[`runs.${r.mode}`] ?? 0) + 1;
    d.stats[`hero.${r.heroId}.runs`] = (d.stats[`hero.${r.heroId}.runs`] ?? 0) + 1;
    d.stats['kills.total'] = (d.stats['kills.total'] ?? 0) + r.kills;
    d.stats['score.best'] = Math.max(d.stats['score.best'] ?? 0, r.score);
    if (r.status === 'won') d.stats['runs.won'] = (d.stats['runs.won'] ?? 0) + 1;
    this.commit(d);
  }

  unlockCard(id: string): boolean {
    if (this.s.prog.cards.includes(id)) return false;
    const d = this.copy();
    d.prog.cards.push(id);
    this.commit(d);
    return true;
  }

  unlockHero(id: string): boolean {
    if (this.s.prog.heroes.includes(id)) return false;
    const d = this.copy();
    d.prog.heroes.push(id);
    this.commit(d);
    return true;
  }

  buyNode(id: string, cost: number): boolean {
    if (this.s.prog.nodes.includes(id)) return false;
    if (this.s.wallet.impulse < cost) {
      throw new RepoError('E_BALANCE', `импульсов не хватает: ${this.s.wallet.impulse} из ${cost}`);
    }
    const d = this.copy();
    d.prog.nodes.push(id);
    d.prog.nodeAt[id] = Date.now();
    d.wallet.impulse -= cost;
    this.push(d, 'impulse', -cost, `node:${id}`);
    this.commit(d);
    return true;
  }

  refundNode(id: string, amount: number): boolean {
    if (!this.s.prog.nodes.includes(id)) return false;
    const d = this.copy();
    d.prog.nodes = d.prog.nodes.filter((n) => n !== id);
    delete d.prog.nodeAt[id];
    const back = Math.max(0, Math.round(amount));
    d.wallet.impulse += back;
    this.push(d, 'impulse', back, 'treeReward');
    this.commit(d);
    return true;
  }

  claimStatus(id: string): boolean {
    if (this.s.prog.statuses.includes(id)) return false;
    const d = this.copy();
    d.prog.statuses.push(id);
    this.commit(d);
    return true;
  }

  campaignGet(): CampaignState {
    return {
      chapter: this.s.campaign.chapter,
      node: this.s.campaign.node,
      cleared: [...this.s.campaign.cleared],
      endings: [...this.s.campaign.endings],
    };
  }

  campaignAdvance(chapter: number, node: number, nodeId: string): CampaignState {
    const d = this.copy();
    if (!d.campaign.cleared.includes(nodeId)) d.campaign.cleared.push(nodeId);
    d.campaign.chapter = Math.max(1, chapter);
    d.campaign.node = Math.max(0, node);
    this.commit(d);
    return this.campaignGet();
  }

  campaignSetEnding(key: string): boolean {
    if (this.s.campaign.endings.includes(key)) return false;
    const d = this.copy();
    d.campaign.endings.push(key);
    d.player.ending = key;
    d.stats[`ending.${key}`] = 1;
    this.commit(d);
    return true;
  }

  campaignReset(): void {
    const d = this.copy();
    d.campaign = { chapter: 1, node: 0, cleared: [], endings: d.campaign.endings };
    this.commit(d);
  }

  exportFile(): string {
    const body = toB64(JSON.stringify(this.s));
    const code = formatCode(fingerprint(body));
    return `NEUDALEN|v${SAVE_VERSION}|${code}\n${body}`;
  }

  importFile(text: string): void {
    const lines = text.trim().split('\n');
    const head = lines[0];
    const body = lines[1];
    if (!head || !body) throw new RepoError('E_FORMAT', 'опись повреждена');
    const parts = head.split('|');
    if (parts[0] !== 'NEUDALEN') throw new RepoError('E_FORMAT', 'чужая опись');
    const code = formatCode(fingerprint(body));
    if (parts[2] !== code) throw new RepoError('E_CODE', 'код не совпадает с описью');
    const parsed = JSON.parse(fromB64(body)) as SaveState;
    if (parsed.v !== SAVE_VERSION) throw new RepoError('E_VERSION', `версия описи ${parsed.v}, нужна ${SAVE_VERSION}`);
    this.s = parsed;
    this.persist();
  }

  reset(): void {
    this.s = freshSave();
    this.persist();
  }
}
