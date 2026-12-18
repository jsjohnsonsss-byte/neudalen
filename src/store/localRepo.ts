import {
  freshLottery, freshSave, freshShop, freshVip, freshWheel, dayKey, loadSave,
  normalize, weekKey, writeSave,
} from './db';
import { formatCode, fingerprint, fromB64, RepoError, toB64, uuid } from './code';
import { ITEM_BY_ID, isOnePerPlayer } from './defs';
import { SAVE_VERSION } from '../version';
import { ACH, ARTIFACTS, LOTTERY, VIP, WHEEL } from '../sim/content';
import type { Repo, WheelSpin, WheelSpinResult, LotteryResult, LotteryTicket, AchievementReward } from './repo';
import type {
  CampaignState, Currency, ItemInstance, RunRecord, SaveState, VipState, Wallet, WheelState,
} from './types';

const IMPULSE_REASONS = ['run', 'achievement', 'dailySeed', 'treeReward', 'season', 'manual'];
const LEDGER_CAP = 500;
const RUNS_CAP = 200;
const TRADE_LOCK_MS = 72 * 3600 * 1000;
const EPIC_LOCK_MS = 30 * 24 * 3600 * 1000;
const HOUR_MS = 3600 * 1000;

interface SlotLike {
  id: string;
  weight?: number;
  w?: number;
  type?: string;
  amount?: number;
  itemId?: string;
  hours?: number;
  evBits?: number;
  label?: string;
}

interface VipTierLike {
  id: string;
  hours: number;
  price?: { keys?: number; bits?: number };
  perks?: string[];
}

interface LotteryLike {
  minNumber?: number;
  maxNumber?: number;
  adsPerTicket?: number;
  splitFive?: number;
  splitFour?: number;
  splitThree?: number;
  poolPerWeek?: number;
  dailyCap?: number;
}

interface WheelLike {
  slots?: SlotLike[];
  freeSpins?: number;
  adSpins?: number;
  dailyCap?: number;
  pitySlot?: string;
  pityAfter?: number;
}

export class LocalRepo implements Repo {
  private s: SaveState;

  constructor(state?: SaveState) {
    this.s = state ?? loadSave();
    this.rollDays();
  }

  get state(): SaveState {
    return this.s;
  }

  persist(): void {
    if (!writeSave(this.s)) throw new RepoError('E_STORAGE', 'канал хранения переполнен');
  }

  replaceState(next: SaveState): void {
    this.s = normalize(next);
    this.rollDays();
    this.persist();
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

  /* суточные и недельные сбросы */
  private rollDays(now = Date.now()): void {
    const day = dayKey(now);
    const week = weekKey(now);
    let touched = false;

    if (this.s.wheel.day !== day) {
      this.s.wheel = { ...freshWheel(now) };
      touched = true;
    }
    if (this.s.shop.day !== day) {
      this.s.shop = { ...freshShop(now) };
      touched = true;
    }
    if (this.s.lottery.week !== week) {
      this.s.lottery = {
        ...this.s.lottery,
        week,
        adMarks: 0,
        tickets: [],
      };
      touched = true;
    }
    if (this.s.vip.until > 0 && this.s.vip.until <= now) {
      this.s.vip = { tierId: '', until: 0, purchasedAt: this.s.vip.purchasedAt, adFree: this.s.vip.adFree };
      touched = true;
    }
    if (touched) this.persist();
  }

  /* ── кошелёк ── */

  wallet(): Wallet {
    return { ...this.s.wallet };
  }

  credit(cur: Currency, amount: number, reason: string): Wallet {
    if (!Number.isFinite(amount) || amount < 0) throw new RepoError('E_AMOUNT', 'некорректное начисление');
    if (cur === 'impulse' && !IMPULSE_REASONS.includes(reason)) {
      throw new RepoError('E_IMPULSE', `импульсы не выдаются из источника: ${reason}`);
    }
    const d = this.copy();
    d.wallet[cur] = d.wallet[cur] + Math.round(amount);
    this.push(d, cur, Math.round(amount), reason);
    this.commit(d);
    return { ...d.wallet };
  }

  spend(cur: Currency, amount: number, reason: string): Wallet {
    const cost = Math.round(amount);
    if (!Number.isFinite(cost) || cost <= 0) throw new RepoError('E_AMOUNT', 'некорректное списание');
    if (this.s.wallet[cur] < cost) {
      throw new RepoError('E_BALANCE', `не хватает: ${this.s.wallet[cur]} из ${cost}`);
    }
    const d = this.copy();
    d.wallet[cur] = d.wallet[cur] - cost;
    this.push(d, cur, -cost, reason);
    this.commit(d);
    return { ...d.wallet };
  }

  /* ── предметы ── */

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

    const taken = new Set(same.map((i) => i.serial));
    let serial = 1;
    while (taken.has(serial)) serial += 1;

    const inst: ItemInstance = {
      id: uuid(),
      defId,
      serial,
      ownerId: d.player.id,
      rolls: {},
      seals: 0,
      mintedAt: Date.now(),
      tradableAfter: Date.now() + TRADE_LOCK_MS,
    };

    d.items.push(inst);
    d.stats[`items.minted.${defId}`] = (d.stats[`items.minted.${defId}`] ?? 0) + 1;
    void reason;
    this.commit(d);
    return { ...inst };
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
    if (def && (def.rarity === 'epic' || def.rarity === 'mythic' || def.rarity === 'unique')) {
      inst.tradableAfter = Date.now() + EPIC_LOCK_MS;
    } else {
      inst.tradableAfter = Date.now() + TRADE_LOCK_MS;
    }

    this.commit(d);
    return { ...inst };
  }

  /* ── забеги ── */

  addRun(r: RunRecord): void {
    const d = this.copy();
    d.runs.push({ ...r, syn: r.syn ? [...r.syn] : [] });
    if (d.runs.length > RUNS_CAP) d.runs = d.runs.slice(-RUNS_CAP);

    const st = d.stats;
    st['runs.total'] = (st['runs.total'] ?? 0) + 1;
    st[`runs.${r.mode}`] = (st[`runs.${r.mode}`] ?? 0) + 1;
    st[`hero.${r.heroId}.runs`] = (st[`hero.${r.heroId}.runs`] ?? 0) + 1;
    st['kills.total'] = (st['kills.total'] ?? 0) + r.kills;
    st['score.best'] = Math.max(st['score.best'] ?? 0, r.score);
    st['score.sum'] = (st['score.sum'] ?? 0) + r.score;
    if (r.status === 'won') st['runs.won'] = (st['runs.won'] ?? 0) + 1;

    this.commit(d);
  }

  /* ── разблокировки ── */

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

  claimStatus(id: string): boolean {
    if (this.s.prog.statuses.includes(id)) return false;
    const d = this.copy();
    d.prog.statuses.push(id);
    this.commit(d);
    return true;
  }

  /* ── тракт ── */

  buyNode(id: string, cost: number): boolean {
    if (this.s.prog.nodes.includes(id)) return false;
    const price = Math.round(cost);
    if (this.s.wallet.impulse < price) {
      throw new RepoError('E_BALANCE', `импульсов не хватает: ${this.s.wallet.impulse} из ${price}`);
    }
    const d = this.copy();
    d.prog.nodes.push(id);
    d.prog.nodeAt[id] = Date.now();
    d.wallet.impulse -= price;
    this.push(d, 'impulse', -price, `node:${id}`);
    this.commit(d);
    return true;
  }

  refundNode(id: string, amount: number): boolean {
    if (!this.s.prog.nodes.includes(id)) return false;
    const back = Math.max(0, Math.round(amount));
    const d = this.copy();
    d.prog.nodes = d.prog.nodes.filter((n) => n !== id);
    delete d.prog.nodeAt[id];
    d.wallet.impulse += back;
    this.push(d, 'impulse', back, 'treeReward');
    this.commit(d);
    return true;
  }

  /* ── достижения ── */

  claimAchievement(id: string): AchievementReward[] {
    const def = ACH.byId.get(id);
    if (!def) throw new RepoError('E_NODEF', `нет достижения: ${id}`);
    if (this.s.achieved.includes(id)) throw new RepoError('E_CLAIMED', 'уже получено');

    const have = this.s.stats[def.stat] ?? 0;
    if (have < def.gte) {
      throw new RepoError('E_LOCK', `условие не выполнено: ${have} из ${def.gte}`);
    }
    if (def.requires) {
      for (const req of def.requires) {
        if (!this.s.achieved.includes(req)) throw new RepoError('E_LOCK', `сначала предыдущее: ${req}`);
      }
    }

    const d = this.copy();
    d.achieved.push(id);

    const rewards: AchievementReward[] = [];
    for (const rw of def.rewards ?? []) {
      const kind = String(rw.type);
      const amount = typeof rw.amount === 'number' ? Math.round(rw.amount) : 0;
      const rid = typeof rw.id === 'string' ? rw.id : '';

      if (kind === 'bits' && amount > 0) {
        d.wallet.bits += amount;
        this.push(d, 'bits', amount, 'achievement');
      } else if (kind === 'keys' && amount > 0) {
        d.wallet.keys += amount;
        this.push(d, 'keys', amount, 'achievement');
      } else if (kind === 'impulse' && amount > 0) {
        d.wallet.impulse += amount;
        this.push(d, 'impulse', amount, 'achievement');
      } else if (kind === 'status' && rid) {
        if (!d.prog.statuses.includes(rid)) d.prog.statuses.push(rid);
      } else if (kind === 'hero' && rid) {
        if (!d.prog.heroes.includes(rid)) d.prog.heroes.push(rid);
      } else if (kind === 'card' && rid) {
        if (!d.prog.cards.includes(rid)) d.prog.cards.push(rid);
      }

      rewards.push({ type: kind, amount, id: rid || undefined });
    }

    this.commit(d);
    return rewards;
  }

  /* ── колесо ── */

  private wheelCfg(): WheelLike {
    return WHEEL as unknown as WheelLike;
  }

  private wheelSlots(): SlotLike[] {
    const list = this.wheelCfg().slots ?? [];
    return list.filter((s) => Number(s.weight ?? s.w ?? 0) > 0 || s.id === this.wheelCfg().pitySlot);
  }

  private weightOf(s: SlotLike): number {
    const w = Number(s.weight ?? s.w ?? 0);
    return Number.isFinite(w) && w > 0 ? w : 0;
  }

  private pickSlot(): SlotLike | null {
    const list = this.wheelSlots();
    if (list.length === 0) return null;
    const total = list.reduce((sum, s) => sum + this.weightOf(s), 0);
    if (total <= 0) return list[0] ?? null;

    let roll = Math.random() * total;
    for (const s of list) {
      roll -= this.weightOf(s);
      if (roll <= 0) return s;
    }
    return list[list.length - 1] ?? null;
  }

  wheelSpin(kind: 'free' | 'ad'): WheelSpin {
    this.rollDays();
    const cfg = this.wheelCfg();
    const freeLimit = Number(cfg.freeSpins ?? 6);
    const adLimit = Number(cfg.adSpins ?? 6);
    const dailyCap = Number(cfg.dailyCap ?? 12);
    const pityAfter = Number(cfg.pityAfter ?? 200);
    const pitySlot = String(cfg.pitySlot ?? 'jackpot');

    const w = this.s.wheel;
    if (w.used + w.adUsed >= dailyCap) throw new RepoError('E_LIMIT', 'дневной лимит спинов исчерпан');
    if (kind === 'free' && w.used >= freeLimit) throw new RepoError('E_LIMIT', 'свободные спины кончились');
    if (kind === 'ad' && w.adUsed >= adLimit) throw new RepoError('E_LIMIT', 'спины за рекламу кончились');

    const d = this.copy();
    d.wheel.used += kind === 'free' ? 1 : 0;
    d.wheel.adUsed += kind === 'ad' ? 1 : 0;
    d.wheel.pity += 1;
    d.wheel.lastAt = Date.now();

    let pityHit = false;
    let slot: SlotLike | null = null;

    if (d.wheel.pity >= pityAfter) {
      pityHit = true;
      slot = this.wheelSlots().find((s) => s.id === pitySlot) ?? this.pickSlot();
      d.wheel.pity = 0;
    } else {
      slot = this.pickSlot();
    }

    const result: WheelSpinResult = {
      slotId: slot ? slot.id : 'empty',
      type: slot ? String(slot.type ?? 'bits') : 'bits',
      amount: slot ? Math.round(Number(slot.amount ?? 0)) : 0,
      itemId: slot && slot.itemId ? String(slot.itemId) : null,
      pityHit,
    };

    if (slot) {
      const t = result.type;
      if (t === 'bits' && result.amount > 0) {
        d.wallet.bits += result.amount;
        this.push(d, 'bits', result.amount, 'wheel');
      } else if (t === 'keys' && result.amount > 0) {
        d.wallet.keys += result.amount;
        this.push(d, 'keys', result.amount, 'wheel');
      } else if (t === 'vip') {
        const hours = Math.max(1, Math.round(Number(slot.hours ?? 2)));
        d.vip = {
          tierId: `vip_${hours}`,
          until: Date.now() + hours * HOUR_MS,
          purchasedAt: Date.now(),
          adFree: true,
        };
      } else if (t === 'item' && result.itemId && ITEM_BY_ID.has(result.itemId)) {
        const def = ITEM_BY_ID.get(result.itemId)!;
        const same = d.items.filter((i) => i.defId === def.id);
        const allowed =
          (def.maxSupply === null || same.length < def.maxSupply) &&
          (!isOnePerPlayer(def) || !same.some((i) => i.ownerId === d.player.id));
        if (allowed) {
          const taken = new Set(same.map((i) => i.serial));
          let serial = 1;
          while (taken.has(serial)) serial += 1;
          d.items.push({
            id: uuid(),
            defId: def.id,
            serial,
            ownerId: d.player.id,
            rolls: {},
            seals: 0,
            mintedAt: Date.now(),
            tradableAfter: Date.now() + TRADE_LOCK_MS,
          });
        } else {
          d.wallet.bits += 200;
          this.push(d, 'bits', 200, 'wheel');
        }
      }
    }

    this.commit(d);
    return { result, state: { ...d.wheel } };
  }

  wheelReset(): WheelState {
    const d = this.copy();
    d.wheel = { ...d.wheel, used: 0, adUsed: 0 };
    this.commit(d);
    return { ...d.wheel };
  }

  /* ── лотерея ── */

  private lotteryCfg(): LotteryLike {
    return LOTTERY as unknown as LotteryLike;
  }

  ticketAdUsed(): number {
    this.rollDays();
    const cap = Number(this.lotteryCfg().adsPerTicket ?? 3);
    const d = this.copy();
    d.lottery.adMarks = Math.min(cap, d.lottery.adMarks + 1);
    this.commit(d);
    return d.lottery.adMarks;
  }

  ticketAdd(): LotteryTicket {
    this.rollDays();
    const cfg = this.lotteryCfg();
    const need = Number(cfg.adsPerTicket ?? 3);
    const lo = Number(cfg.minNumber ?? 11111);
    const hi = Number(cfg.maxNumber ?? 99999);

    if (this.s.lottery.adMarks < need) {
      throw new RepoError('E_MARKS', `нужно отметок: ${need}, есть ${this.s.lottery.adMarks}`);
    }
    if (this.s.lottery.tickets.length >= 12) {
      throw new RepoError('E_LIMIT', 'билетов на неделю больше нет');
    }

    const span = Math.max(1, hi - lo + 1);
    const number = lo + Math.floor(Math.random() * span);
    const ticket: LotteryTicket = { number, at: Date.now(), verified: true };

    const d = this.copy();
    d.lottery.adMarks = Math.max(0, d.lottery.adMarks - need);
    d.lottery.tickets.push(ticket);
    this.commit(d);
    return { ...ticket };
  }

  lotteryDraw(now = Date.now()): LotteryResult {
    this.rollDays(now);
    const cfg = this.lotteryCfg();
    const lo = Number(cfg.minNumber ?? 11111);
    const hi = Number(cfg.maxNumber ?? 99999);
    const span = Math.max(1, hi - lo + 1);
    const number = lo + Math.floor(Math.random() * span);

    const pool = Math.max(1000, Number(cfg.poolPerWeek ?? 1_000_000));
    const parts = [
      Number(cfg.splitFive ?? 0.8),
      Number(cfg.splitFour ?? 0.15),
      Number(cfg.splitThree ?? 0.05),
    ];

    const d = this.copy();
    const hits: { ticket: number; matched: number }[] = [];
    for (const t of d.lottery.tickets) {
      const m = matchDigits(t.number, number);
      if (m >= 3) hits.push({ ticket: t.number, matched: m });
    }

    const byFive = hits.filter((h) => h.matched === 5);
    const byFour = hits.filter((h) => h.matched === 4);
    const byThree = hits.filter((h) => h.matched === 3);

    const share = (bucket: { ticket: number; matched: number }[], p: number): number => {
      if (bucket.length === 0) return 0;
      return Math.floor((pool * p) / bucket.length);
    };

    const payouts: { ticket: number; tier: number; bits: number }[] = [];
    const p5 = share(byFive, parts[0]!);
    const p4 = share(byFour, parts[1]!);
    const p3 = share(byThree, parts[2]!);

    for (const h of byFive) {
      payouts.push({ ticket: h.ticket, tier: 5, bits: p5 });
      d.wallet.bits += p5;
      if (p5 > 0) this.push(d, 'bits', p5, 'season');
    }
    for (const h of byFour) {
      payouts.push({ ticket: h.ticket, tier: 4, bits: p4 });
      d.wallet.bits += p4;
      if (p4 > 0) this.push(d, 'bits', p4, 'season');
    }
    for (const h of byThree) {
      payouts.push({ ticket: h.ticket, tier: 3, bits: p3 });
      d.wallet.bits += p3;
      if (p3 > 0) this.push(d, 'bits', p3, 'season');
    }

    const matched = hits.length > 0 ? Math.max(...hits.map((h) => h.matched)) : 0;
    const total = payouts.reduce((s, p) => s + p.bits, 0);

    d.lottery.draws.push({
      week: d.lottery.week,
      number,
      payout: total,
      matched,
    });
    if (d.lottery.draws.length > 24) d.lottery.draws = d.lottery.draws.slice(-24);
    d.lottery.lastClaimAt = now;

    this.commit(d);
    return { number, matched, payouts, state: { ...d.lottery } };
  }

  /* ── допуск ── */

  vipBuy(tierId: string): VipState {
    const tiers = (VIP.tiers ?? []) as unknown as VipTierLike[];
    const tier = tiers.find((t) => t.id === tierId);
    if (!tier) throw new RepoError('E_NODEF', `нет тарифа: ${tierId}`);

    const keys = Math.max(0, Math.round(Number(tier.price?.keys ?? 0)));
    if (keys > 0) {
      if (this.s.wallet.keys < keys) {
        throw new RepoError('E_BALANCE', `ключей не хватает: ${this.s.wallet.keys} из ${keys}`);
      }
    }

    const d = this.copy();
    if (keys > 0) {
      d.wallet.keys -= keys;
      this.push(d, 'keys', -keys, 'vip');
    }
    const hours = Math.max(1, Math.round(Number(tier.hours ?? 2)));
    const base = Math.max(Date.now(), d.vip.until);
    d.vip = {
      tierId,
      until: base + hours * HOUR_MS,
      purchasedAt: Date.now(),
      adFree: true,
    };
    this.commit(d);
    return { ...d.vip };
  }

  vipActive(now = Date.now()): boolean {
    return this.s.vip.until > now;
  }

  /* ── надзиратели и дроп ── */

  bossKillDone(bossId: string): ItemInstance | null {
    const d = this.copy();
    d.bossKills = (d.bossKills ?? 0) + 1;
    this.commit(d);

    const pool = ARTIFACTS.filter((a) => a.dropFrom === bossId || a.dropFrom === 'any');
    if (pool.length === 0) return null;

    const pity = d.bossKills % 40 === 0;
    const weighted = pool.map((a) => ({ a, w: Math.max(1, a.dropWeight ?? 1) }));
    const total = weighted.reduce((s, x) => s + x.w, 0);
    let roll = pity ? total : Math.random() * total;
    let pick = weighted[weighted.length - 1]!.a;
    for (const x of weighted) {
      roll -= x.w;
      if (roll <= 0) {
        pick = x.a;
        break;
      }
    }

    try {
      return this.grantItem(pick.id, 'boss');
    } catch {
      return null;
    }
  }

  /* ── контур ── */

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
    if (nodeId && !d.campaign.cleared.includes(nodeId)) d.campaign.cleared.push(nodeId);
    d.campaign.chapter = Math.min(12, Math.max(1, Math.round(chapter)));
    d.campaign.node = Math.max(0, Math.round(node));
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

  /* ── копия ── */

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

    let parsed: SaveState;
    try {
      parsed = JSON.parse(fromB64(body)) as SaveState;
    } catch {
      throw new RepoError('E_FORMAT', 'опись не читается');
    }
    if (parsed.v !== SAVE_VERSION) {
      throw new RepoError('E_VERSION', `версия описи ${parsed.v}, нужна ${SAVE_VERSION}`);
    }

    this.s = normalize(parsed);
    this.rollDays();
    this.persist();
  }

  reset(): void {
    this.s = freshSave();
    this.persist();
  }
}

function matchDigits(a: number, b: number): number {
  const sa = String(a).padStart(5, '0');
  const sb = String(b).padStart(5, '0');
  let n = 0;
  for (let i = 0; i < 5; i++) {
    if (sa[sa.length - 1 - i] !== sb[sb.length - 1 - i]) break;
    n += 1;
  }
  return n;
}

export { freshLottery, freshShop, freshWheel, freshVip };
