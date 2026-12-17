import { freshSave, loadSave, writeSave } from './db';
import { formatCode, fingerprint, RepoError, toB64, fromB64, uuid } from './code';
import { ITEM_BY_ID, isOnePerPlayer } from './defs';
import { SAVE_VERSION } from '../version';
import {
  ACH_BY_ID, ARTIFACT_BY_ID, LOTTERY, SHOP, STATUS_BY_ID, VIP, WHEEL, DROPS,
} from '../sim/content';
import { statValue } from '../sim/achievements';
import { canSpin, normalizeWheel, spin, todayKey } from '../sim/wheel';
import { canBuy, normalizeShop, priceOf, rotated } from '../sim/shop';
import {
  drawNumber, matches, numberFrom, normalizeLottery, splitPool, ticketAllowed, weekOf,
} from '../sim/lottery';
import { rollDrop, rollParams } from '../sim/artifacts';
import { Rng } from '../sim/rng';
import type { Repo, SpinOutcome } from './repo';
import type { LotteryTicket } from '../sim/lottery';
import type { Reward } from '../sim/types';
import type {
  CampaignState, Currency, ItemInstance, RunRecord, SaveState, VipState, Wallet,
} from './types';

const IMPULSE_REASONS = ['run', 'achievement', 'dailySeed', 'treeReward', 'season', 'manual', 'lottery'];
const LEDGER_CAP = 500;

export class LocalRepo implements Repo {
  private s: SaveState;
  private rng: Rng;

  constructor(state?: SaveState, seed = Date.now() % 1000003) {
    this.s = state ?? loadSave();
    this.rng = new Rng(seed >>> 0);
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
    if (cur === 'bits') d.stats['bits.earned'] = (d.stats['bits.earned'] ?? 0) + amount;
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

  private mint(
    d: SaveState,
    defId: string,
    rolls: Record<string, number | string>
  ): ItemInstance {
    const def = ITEM_BY_ID.get(defId);
    const art = ARTIFACT_BY_ID.get(defId);
    if (!def && !art) throw new RepoError('E_NODEF', `нет в описи: ${defId}`);

    const maxSupply = art ? art.maxSupply : def?.maxSupply ?? null;
    const tradable = art ? art.tradable : def?.tradable ?? false;
    const same = d.items.filter((i) => i.defId === defId);

    if (maxSupply !== null && same.length >= maxSupply) {
      throw new RepoError('E_SUPPLY', `тираж исчерпан: ${defId}`);
    }
    const onePer = art
      ? art.tier === 'epic' || art.tier === 'mythic' || art.tier === 'unique'
      : def
        ? isOnePerPlayer(def)
        : false;
    if (onePer && same.some((i) => i.ownerId === d.player.id)) {
      throw new RepoError('E_OWNED', `экземпляр уже в описи: ${defId}`);
    }

    const serials = same.map((i) => i.serial);
    let serial = 1;
    while (serials.includes(serial)) serial += 1;

    const inst: ItemInstance = {
      id: uuid(),
      defId,
      serial,
      ownerId: d.player.id,
      rolls,
      seals: 0,
      mintedAt: Date.now(),
      tradableAfter: Date.now() + 72 * 3600 * 1000,
    };
    d.items.push(inst);
    if (serial === 1) d.stats['items.serialOne'] = (d.stats['items.serialOne'] ?? 0) + 1;
    void tradable;
    return inst;
  }

  grantItem(defId: string, reason: string, rolls?: Record<string, number | string>): ItemInstance {
    const d = this.copy();
    const inst = this.mint(d, defId, rolls ?? {});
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

    const art = ARTIFACT_BY_ID.get(inst.defId);
    const def = ITEM_BY_ID.get(inst.defId);
    const tradable = art ? art.tradable : def?.tradable ?? false;
    if (!tradable) throw new RepoError('E_NOTRADE', 'экземпляр не передаётся');

    const onePer = art
      ? art.tier === 'epic' || art.tier === 'mythic' || art.tier === 'unique'
      : def
        ? isOnePerPlayer(def)
        : false;
    if (onePer && d.items.some((i) => i.defId === inst.defId && i.ownerId === toOwner)) {
      throw new RepoError('E_OWNED', 'у получателя уже есть такой экземпляр');
    }

    inst.ownerId = toOwner;
    inst.seals += 1;
    if (inst.seals >= 10) d.stats['trade.sealsTen'] = 1;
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
    d.stats['hero.runs'] = (d.stats['hero.runs'] ?? 0) + 1;
    d.stats['kills.total'] = (d.stats['kills.total'] ?? 0) + r.kills;
    d.stats['score.best'] = Math.max(d.stats['score.best'] ?? 0, r.score);
    if (r.status === 'won') {
      d.stats['runs.won'] = (d.stats['runs.won'] ?? 0) + 1;
      d.stats['campaign.chapter'] = Math.max(d.stats['campaign.chapter'] ?? 1, d.campaign.chapter);
    }
    if (r.kills === 0 && r.status === 'won') d.stats['runs.zeroKills'] = (d.stats['runs.zeroKills'] ?? 0) + 1;
    this.commit(d);
  }

  private creditFamily(familyKills: Record<string, number>): void {
    if (Object.keys(familyKills).length === 0) return;
    const d = this.copy();
    for (const [fam, n] of Object.entries(familyKills)) {
      d.stats[`kills.family.${fam}`] = (d.stats[`kills.family.${fam}`] ?? 0) + n;
    }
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
    if (!STATUS_BY_ID.has(id)) return false;
    if (this.s.prog.statuses.includes(id)) return false;
    const d = this.copy();
    d.prog.statuses.push(id);
    this.commit(d);
    return true;
  }

  claimAchievement(id: string): Reward[] {
    const def = ACH_BY_ID.get(id);
    if (!def) throw new RepoError('E_ACH', `нет достижения: ${id}`);
    if (this.s.achieved.includes(id)) throw new RepoError('E_CLAIMED', 'уже внесено в опись');
    if (statValue(this.s.stats, def.stat) < def.gte) throw new RepoError('E_LOCKED', 'условие не выполнено');

    const d = this.copy();
    d.achieved.push(id);
    const granted: Reward[] = [];

    for (const r of def.rewards) {
      if (r.type === 'bits' && r.amount) {
        d.wallet.bits += r.amount;
        d.stats['bits.earned'] = (d.stats['bits.earned'] ?? 0) + r.amount;
        this.push(d, 'bits', r.amount, 'achievement');
      } else if (r.type === 'keys' && r.amount) {
        d.wallet.keys += r.amount;
        this.push(d, 'keys', r.amount, 'achievement');
      } else if (r.type === 'impulse' && r.amount) {
        d.wallet.impulse += r.amount;
        this.push(d, 'impulse', r.amount, 'achievement');
      } else if (r.type === 'status' && r.id) {
        if (!d.prog.statuses.includes(r.id)) d.prog.statuses.push(r.id);
      } else if (r.type === 'card' && r.id) {
        if (!d.prog.cards.includes(r.id)) d.prog.cards.push(r.id);
      } else if (r.type === 'hero' && r.id) {
        if (!d.prog.heroes.includes(r.id)) d.prog.heroes.push(r.id);
      }
      granted.push(r);
    }

    this.commit(d);
    return granted;
  }

  private applyRewards(d: SaveState, rewards: Reward[]): void {
    for (const r of rewards) {
      if (r.type === 'bits' && r.amount) {
        d.wallet.bits += r.amount;
        d.stats['bits.earned'] = (d.stats['bits.earned'] ?? 0) + r.amount;
      } else if (r.type === 'keys' && r.amount) {
        d.wallet.keys += r.amount;
      } else if (r.type === 'impulse' && r.amount) {
        d.wallet.impulse += r.amount;
      } else if (r.type === 'status' && r.id) {
        if (!d.prog.statuses.includes(r.id)) d.prog.statuses.push(r.id);
      }
    }
  }

  private grantVip(d: SaveState, hours: number, tierId: string): void {
    const until = Math.max(Date.now(), d.vip.until) + hours * 3600 * 1000;
    d.vip = { until, tierId, adFree: d.vip.adFree || tierId.includes('30d') };
  }

  wheelReset(): void {
    const d = this.copy();
    d.wheel = { date: todayKey(), used: 0, pity: d.wheel.pity, adUsed: 0 };
    this.commit(d);
  }

  wheelSpin(kind: 'free' | 'ad'): SpinOutcome {
    const state = normalizeWheel(this.s.wheel);
    if (!canSpin(state, WHEEL, kind)) throw new RepoError('E_WHEEL_LIMIT', 'спины закончились');

    const res = spin(WHEEL, state, kind, this.rng);
    const d = this.copy();
    d.wheel = res.state;

    const rewards: Reward[] = [];
    const r = res.result;
    if (r.type === 'bits') {
      const amount = Math.round(r.amount * (this.vipActive() ? 1.25 : 1));
      rewards.push({ type: 'bits', amount });
      this.applyRewards(d, rewards);
      this.push(d, 'bits', amount, 'wheel');
    } else if (r.type === 'keys') {
      rewards.push({ type: 'keys', amount: r.amount });
      this.applyRewards(d, rewards);
      this.push(d, 'keys', r.amount, 'wheel');
    } else if (r.type === 'impulse') {
      rewards.push({ type: 'impulse', amount: r.amount });
      this.applyRewards(d, rewards);
      this.push(d, 'impulse', r.amount, 'wheel');
    } else if (r.type === 'vip') {
      this.grantVip(d, r.hours, `vip_${r.hours}h`);
      rewards.push({ type: 'spin', amount: r.hours });
    } else if (r.type === 'item' && r.itemId) {
      try {
        this.mint(d, r.itemId, {});
        rewards.push({ type: 'card', id: r.itemId });
      } catch {
        d.wallet.bits += 200;
        this.push(d, 'bits', 200, 'wheel');
        rewards.push({ type: 'bits', amount: 200 });
      }
    }

    if (r.pityHit) d.stats['wheel.pityHit'] = 1;
    if (d.wheel.used >= WHEEL.dailyCap) d.stats['wheel.fullDay'] = 1;
    this.commit(d);
    return { result: r, rewards, wallet: { ...d.wallet } };
  }

  shopBuy(entryId: string): ItemInstance {
    const entry = SHOP.entries.find((e) => e.id === entryId);
    if (!entry) throw new RepoError('E_SHOP', 'позиция не найдена');
    if (entry.rotateEveryDays > 0 && !rotated(entry, Date.now())) throw new RepoError('E_SHOP', 'позиция вне ротации');

    const state = normalizeShop(this.s.shop);
    if (!canBuy(entry, state)) throw new RepoError('E_LIMIT', 'лимит на сегодня исчерпан');

    const isDaily = entry.section === 'день';
    const price = priceOf(entry, SHOP, isDaily);
    if (price.bits > this.s.wallet.bits) throw new RepoError('E_BALANCE', `бит не хватает: ${this.s.wallet.bits} из ${price.bits}`);
    if (price.keys > this.s.wallet.keys) throw new RepoError('E_BALANCE', `ключей не хватает: ${this.s.wallet.keys} из ${price.keys}`);

    const d = this.copy();
    if (price.bits > 0) {
      d.wallet.bits -= price.bits;
      this.push(d, 'bits', -price.bits, `shop:${entry.id}`);
    }
    if (price.keys > 0) {
      d.wallet.keys -= price.keys;
      this.push(d, 'keys', -price.keys, `shop:${entry.id}`);
    }
    d.shop.bought[entry.id] = (d.shop.bought[entry.id] ?? 0) + 1;

    const inst = this.mint(d, entry.itemId, {});
    d.stats['runs.zeroSpend'] = d.stats['runs.zeroSpend'] ?? 0;
    this.commit(d);
    return inst;
  }

  vipBuy(tierId: string): VipState {
    const tier = VIP.tiers.find((t) => t.id === tierId);
    if (!tier) throw new RepoError('E_VIP', 'тариф не найден');
    if (this.s.wallet.keys < tier.priceKeys) {
      throw new RepoError('E_BALANCE', `ключей не хватает: ${this.s.wallet.keys} из ${tier.priceKeys}`);
    }
    const d = this.copy();
    d.wallet.keys -= tier.priceKeys;
    this.push(d, 'keys', -tier.priceKeys, `vip:${tier.id}`);
    const until = Math.max(Date.now(), d.vip.until) + tier.hours * 3600 * 1000;
    d.vip = { until, tierId: tier.id, adFree: d.vip.adFree || tier.hours >= 720 };
    this.commit(d);
    return { ...d.vip };
  }

  vipActive(): boolean {
    return this.s.vip.until > Date.now();
  }

  adFree(): boolean {
    return this.s.vip.adFree;
  }

  ticketAdUsed(): void {
    const d = this.copy();
    d.lottery = normalizeLottery(d.lottery);
    d.lottery.adsToday += 1;
    this.commit(d);
  }

  ticketAdd(): LotteryTicket {
    const state = normalizeLottery(this.s.lottery);
    if (!ticketAllowed(state, LOTTERY)) throw new RepoError('E_LOTTERY', 'лимит банкнот исчерпан');
    const d = this.copy();
    d.lottery = state;
    const seed = (Date.now() + this.s.tickets.length * 7919) >>> 0;
    const ticket: LotteryTicket = {
      id: uuid(),
      number: numberFrom(seed, LOTTERY),
      drawId: weekOf(),
      at: Date.now(),
      verified: true,
    };
    d.lottery.tickets.push(ticket);
    d.tickets.push(ticket);
    this.commit(d);
    return ticket;
  }

  runTicketTick(): boolean {
    const d = this.copy();
    d.lottery = normalizeLottery(d.lottery);
    d.lottery.runsSinceTicket += 1;
    const ready = d.lottery.runsSinceTicket >= LOTTERY.runsPerTicket;
    if (ready) d.lottery.runsSinceTicket = 0;
    this.commit(d);
    return ready;
  }

  ticketPayout(ticketId: string, amount: number): Wallet {
    const d = this.copy();
    d.wallet.bits += Math.max(0, Math.round(amount));
    d.stats['bits.earned'] = (d.stats['bits.earned'] ?? 0) + Math.max(0, Math.round(amount));
    this.push(d, 'bits', Math.max(0, Math.round(amount)), 'lottery');
    this.commit(d);
    void ticketId;
    return { ...d.wallet };
  }

  lotteryDraw(): { number: number; five: number; four: number; three: number; payouts: { ticketId: string; tier: number; amount: number }[] } {
    const state = normalizeLottery(this.s.lottery);
    const drawId = weekOf();
    const number = drawNumber(drawId);

    const mine = state.tickets.filter((t) => t.drawId === drawId);
    let five = 0;
    let four = 0;
    let three = 0;
    const marked: { ticketId: string; tier: number }[] = [];
    for (const t of mine) {
      const m = matches(t.number, number);
      if (m === 5) five += 1;
      else if (m === 4) four += 1;
      else if (m === 3) three += 1;
      if (m !== 0) marked.push({ ticketId: t.id, tier: m });
    }

    const npc = Math.max(0, LOTTERY.npcTickets);
    const npcFive = Math.floor(npc / 9000);
    const npcFour = Math.floor(npc / 900);
    const npcThree = Math.floor(npc / 90);
    const split = splitPool(LOTTERY.poolBits, { five: five + npcFive, four: four + npcFour, three: three + npcThree }, LOTTERY);

    const payouts = marked.map((m) => ({
      ticketId: m.ticketId,
      tier: m.tier,
      amount: m.tier === 5 ? split.five : m.tier === 4 ? split.four : split.three,
    }));

    return { number, five, four, three, payouts };
  }

  bossKillDone(bossId: string): ItemInstance | null {
    const drop = DROPS[bossId];
    const d = this.copy();
    d.bossKills += 1;
    d.bossDry += 1;
    if (d.bossDry >= 40) d.stats['boss.dry'] = Math.max(d.stats['boss.dry'] ?? 0, 40);

    if (!drop) {
      this.commit(d);
      return null;
    }

    const res = rollDrop(ARTIFACTS_LIST(), drop, d.bossDry, this.rng);
    if (!res.defId) {
      this.commit(d);
      return null;
    }

    if (res.tier === 'mythic') d.bossDry = 0;
    const inst = this.mint(d, res.defId, res.rolls);
    this.commit(d);
    return inst;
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
    d.stats['campaign.chapter'] = Math.max(d.stats['campaign.chapter'] ?? 1, d.campaign.chapter);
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

  creditFamilyKills(familyKills: Record<string, number>): void {
    this.creditFamily(familyKills);
  }

  rollArtifactParams(defId: string): Record<string, number | string> {
    const def = ARTIFACT_BY_ID.get(defId);
    if (!def) return {};
    return rollParams(def, this.rng);
  }
}

import { ARTIFACTS } from '../sim/content';
function ARTIFACTS_LIST() {
  return ARTIFACTS;
}
