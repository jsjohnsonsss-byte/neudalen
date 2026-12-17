import type {
  ArtifactDef, CampaignData, CardDef, EnemyDef, HeroDef, LotteryDef,
  ModeDef, ShopDef, VipDef, WheelDef,
} from '../sim/types';
import type { ContentPack } from '../content/runtime';
import { heroPower } from '../sim/heroes';
import { silentCount, totalNodes } from '../sim/campaign';
import { blocker, finalize, info, warning, type Check, type DiffEntry, type Report } from './report';

const ID_RE = /^[a-zA-Z0-9_]{3,32}$/;
const STAT_KEYS = new Set([
  'hp', 'speed', 'dmg', 'rate', 'area', 'range',
  'crit', 'pickup', 'armor', 'luck', 'mass', 'regen',
]);
const RARITIES = new Set(['common', 'uncommon', 'rare', 'epic', 'mythic', 'unique']);
const NETS = new Set(['none', 'seed', 'pass']);
const WINS = new Set(['extract', 'survive', 'score', 'boss', 'records']);

export interface ValidateCtx {
  enemies: EnemyDef[];
  cards: CardDef[];
  heroes: HeroDef[];
  modes: ModeDef[];
  campaign: CampaignData;
  artifacts: ArtifactDef[];
  wheel: WheelDef;
  vip: VipDef;
  shop: ShopDef;
  lottery: LotteryDef;
  baseEnemies: EnemyDef[];
  baseCards: CardDef[];
  baseHeroes: HeroDef[];
  baseModes: ModeDef[];
}

export function validatePack(pack: ContentPack, ctx: ValidateCtx): Report {
  const checks: Check[] = [];
  const diff: DiffEntry[] = [];
  const ids = new Set<string>();

  for (const e of ctx.enemies) {
    const where = { file: 'content/enemies', path: e.id };
    if (!ID_RE.test(e.id)) {
      checks.push(
        blocker('S-ID', `идентификатор недопустим: «${e.id}»`, {
          where,
          fix: 'латиница, цифры и подчёркивание, 3–32 знака',
        })
      );
    }
    if (!e.name || e.name.length > 26) {
      checks.push(blocker('S-NAME', `имя длиннее 26 знаков: «${e.name}»`, { where, fix: 'сократи до трёх слов' }));
    }
    if (!Number.isFinite(e.hp) || e.hp <= 0) {
      checks.push(blocker('S-HP', `HP должно быть больше нуля: ${e.hp}`, { where }));
    }
    if (!Number.isFinite(e.speed) || e.speed < 0 || e.speed > 400) {
      checks.push(blocker('S-SPEED', `скорость вне 0…400: ${e.speed}`, { where }));
    }
    if (!Number.isFinite(e.radius) || e.radius <= 0) {
      checks.push(blocker('S-RADIUS', `радиус должен быть больше нуля: ${e.radius}`, { where }));
    }
    if (ids.has(e.id)) checks.push(blocker('S-DUP', `дубль идентификатора: ${e.id}`, { where }));
    ids.add(e.id);
  }

  const baseEnemyIdsForDup = new Set(ctx.baseEnemies.map((e) => e.id));
  const addedSeen = new Set<string>();
  for (const a of pack.enemiesAdded ?? []) {
    const where = { file: 'content/enemies', path: a.id };
    if (baseEnemyIdsForDup.has(a.id) || addedSeen.has(a.id)) {
      checks.push(
        blocker('S-DUP', `дубль идентификатора: ${a.id}`, {
          where,
          fix: 'задай новое имя идентификатора или удали добавленную сущность',
        })
      );
    }
    addedSeen.add(a.id);
  }

  for (const c of ctx.cards) {
    const where = { file: 'content/cards', path: c.id };
    if (!ID_RE.test(c.id)) checks.push(blocker('S-ID', `идентификатор карты недопустим: «${c.id}»`, { where }));
    if (!RARITIES.has(c.rarity)) checks.push(blocker('S-RARITY', `неизвестная редкость: ${c.rarity}`, { where }));
    if (!Number.isInteger(c.stack) || c.stack < 1) {
      checks.push(blocker('S-STACK', `stack должен быть ≥ 1: ${c.stack}`, { where }));
    }
    if (!Number.isFinite(c.weight) || c.weight < 0) {
      checks.push(blocker('S-WEIGHT', `вес не может быть отрицательным: ${c.weight}`, { where }));
    }
    for (const o of c.ops) {
      if (!STAT_KEYS.has(String(o.stat))) {
        checks.push(
          blocker('G-REF-02', `карта меняет неизвестный стат «${String(o.stat)}»`, {
            where,
            fix: 'выбери стат из реестра характеристик',
          })
        );
      }
      if (!Number.isFinite(o.value)) checks.push(blocker('S-VALUE', `нечисловое значение эффекта в ${c.id}`, { where }));
    }
  }

  if (ctx.cards.length < 150) {
    checks.push(info('G-CNT-2', `карт в описи: ${ctx.cards.length} из 150`, { fix: 'реестр добирается по частям' }));
  }

  for (const hh of ctx.heroes) {
    const where = { file: 'content/heroes', path: hh.id };
    if (!ID_RE.test(hh.id)) checks.push(blocker('S-ID', `идентификатор носителя недопустим: «${hh.id}»`, { where }));
    if (ids.has(hh.id)) checks.push(blocker('S-DUP', `дубль идентификатора: ${hh.id}`, { where }));
    ids.add(hh.id);
    for (const k of Object.keys(hh.stats) as (keyof typeof hh.stats)[]) {
      if (!Number.isFinite(hh.stats[k])) {
        checks.push(blocker('S-VALUE', `носитель ${hh.id}: нечисловой стат «${String(k)}»`, { where }));
      }
    }
    if (!['hex', 'dot', 'ring', 'poly'].includes(hh.rig?.head)) {
      checks.push(blocker('S-RIG', `носитель ${hh.id}: неизвестная форма головы`, { where }));
    }
    if (!['taper', 'block', 'thin'].includes(hh.rig?.torso)) {
      checks.push(blocker('S-RIG', `носитель ${hh.id}: неизвестная форма торса`, { where }));
    }
  }

  if (ctx.heroes.length > 0) {
    const powers = ctx.heroes.map((hh) => heroPower(hh.stats));
    const max = Math.max(...powers);
    const min = Math.min(...powers);
    if (min > 0 && max / min > 1.3) {
      checks.push(
        warning('G-HERO-1', `бюджет носителей разъехался: ${(max / min).toFixed(2)} (предел 1.30)`, {
          where: { file: 'content/heroes', path: 'все' },
          fix: 'подтяни слабого или ослабь сильного',
        })
      );
    }
  }

  if (ctx.heroes.length < 50) {
    checks.push(info('G-CNT-3', `носителей в описи: ${ctx.heroes.length} из 50`, { fix: 'реестр добирается по частям' }));
  }

  for (const m of ctx.modes) {
    const where = { file: 'content/modes', path: m.id };
    if (!ID_RE.test(m.id)) checks.push(blocker('S-ID', `идентификатор режима недопустим: «${m.id}»`, { where }));
    if (m.winSec > m.durationSec) checks.push(blocker('S-MODE', `winSec больше durationSec: ${m.id}`, { where }));
    if (m.enemyPool.length === 0) checks.push(blocker('G-REF-01', `режим «${m.name}» без врагов`, { where }));
    for (const id of m.enemyPool) {
      if (!ctx.enemies.some((e) => e.id === id)) {
        checks.push(
          blocker('G-REF-01', `режим «${m.name}» ссылается на несуществующего врага «${id}»`, {
            where,
            fix: 'создай сущность или убери её из пула',
            impact: `затронет режим ${m.id}`,
          })
        );
      }
    }
    if (m.net && !NETS.has(m.net)) {
      checks.push(blocker('S-MODE', `неизвестный сетевой режим: ${String(m.net)}`, { where }));
    }
    if (m.win && !WINS.has(m.win.type)) {
      checks.push(blocker('S-MODE', `неизвестное условие победы: ${String(m.win.type)}`, { where }));
    }
    const ch = m.unlock?.chapter ?? 1;
    if (ch < 1 || ch > 12) checks.push(blocker('S-MODE', `глава открытия вне 1…12: ${m.id}`, { where }));
  }

  if (ctx.modes.length !== 18) {
    checks.push(info('G-CNT-4', `режимов: ${ctx.modes.length} из 18`, { fix: 'реестр режимов добирается отдельно' }));
  }

  if (ctx.campaign.chapters.length !== 12) {
    checks.push(
      blocker('G-CAM-1', `глав в контуре: ${ctx.campaign.chapters.length} из 12`, {
        where: { file: 'content/campaign', path: 'chapters' },
      })
    );
  }

  for (const ch of ctx.campaign.chapters) {
    const where = { file: 'content/campaign', path: ch.id };
    if (ch.nodes.length < 3 || ch.nodes.length > 5) {
      checks.push(blocker('G-CAM-2', `глава «${ch.name}»: узлов ${ch.nodes.length}, нужно 3…5`, { where }));
    }
    if (!ch.nodes.some((n) => n.kind === 'boss')) {
      checks.push(warning('G-CAM-3', `глава «${ch.name}» без надзирателя`, { where }));
    }
    for (const n of ch.nodes) {
      if (n.mode && !ctx.modes.some((m) => m.id === n.mode)) {
        checks.push(
          blocker('G-REF-05', `узел «${n.title}» ссылается на неизвестный режим «${n.mode}»`, {
            where: { file: 'content/campaign', path: n.id },
          })
        );
      }
      if (n.kind === 'boss' && !n.boss) {
        checks.push(
          blocker('G-REF-06', `узел-надзиратель «${n.title}» без ссылки на босса`, {
            where: { file: 'content/campaign', path: n.id },
          })
        );
      }
      if (n.reward?.card && !ctx.cards.some((c) => c.id === n.reward!.card)) {
        checks.push(
          blocker('G-REF-07', `узел «${n.title}» даёт неизвестную карту`, {
            where: { file: 'content/campaign', path: n.id },
          })
        );
      }
      if (n.reward?.hero && !ctx.heroes.some((hh) => hh.id === n.reward!.hero)) {
        checks.push(
          blocker('G-REF-08', `узел «${n.title}» даёт неизвестного носителя`, {
            where: { file: 'content/campaign', path: n.id },
          })
        );
      }
    }
  }

  if (silentCount(ctx.campaign) !== 9) {
    checks.push(
      info('G-CAM-4', `тихих узлов: ${silentCount(ctx.campaign)} из 9`, {
        where: { file: 'content/campaign', path: 'nodes' },
      })
    );
  }
  if (totalNodes(ctx.campaign) !== 45) {
    checks.push(
      info('G-CAM-5', `узлов истории: ${totalNodes(ctx.campaign)} из 45`, {
        where: { file: 'content/campaign', path: 'nodes' },
      })
    );
  }

  const elements = pack.matrix.elements;
  for (const a of elements) {
    const row = pack.matrix.vs[a] ?? {};
    const values = elements.filter((b) => b !== a).map((b) => row[b] ?? 1);
    const avg = values.length ? values.reduce((x, y) => x + y, 0) / values.length : 1;
    if (avg > 1.2) {
      checks.push(
        warning('G-ECO-1', `элемент «${a}» доминирует: средний множитель ${avg.toFixed(2)}`, {
          where: { file: 'content/matrix', path: a },
          fix: 'снизь множители до среднего ≤ 1.20',
        })
      );
    }
    for (const b of Object.keys(row)) {
      const v = row[b];
      if (!elements.includes(b)) {
        checks.push(
          blocker('G-REF-03', `матрица ссылается на неизвестный элемент «${b}»`, {
            where: { file: 'content/matrix', path: `${a}.${b}` },
          })
        );
      }
      if (!Number.isFinite(v) || v < 0.5 || v > 2) {
        checks.push(
          blocker('S-MATRIX', `множитель ${a}→${b} вне 0.5…2.0: ${String(v)}`, {
            where: { file: 'content/matrix', path: `${a}.${b}` },
          })
        );
      }
    }
  }

  const modIds = new Set<string>();
  for (const rule of pack.modifiers) {
    const where = { file: 'content/modifiers', path: rule.id };
    if (!rule.id || !ID_RE.test(rule.id)) {
      checks.push(blocker('S-ID', `идентификатор правила недопустим: «${rule.id}»`, { where }));
    }
    if (modIds.has(rule.id)) checks.push(blocker('S-DUP', `дубль правила: ${rule.id}`, { where }));
    modIds.add(rule.id);
    if (Object.keys(rule.when).length === 0) {
      checks.push(warning('G-MOD-1', `правило «${rule.id}» без условий применится ко всем`, { where }));
    }
    if (rule.apply.length === 0) {
      checks.push(blocker('G-MOD-2', `правило «${rule.id}» ничего не меняет`, { where }));
    }
    for (const a of rule.apply) {
      if (!STAT_KEYS.has(String(a.stat))) {
        checks.push(blocker('G-REF-02', `правило «${rule.id}» меняет неизвестный стат «${String(a.stat)}»`, { where }));
      }
      if (!Number.isFinite(a.value)) {
        checks.push(blocker('S-VALUE', `нечисловое значение в правиле «${rule.id}»`, { where }));
      }
    }
  }

  const wheelWeight = ctx.wheel.slots.reduce((a, s) => a + Math.max(0, s.weight), 0);
  const wheelEvValue =
    wheelWeight > 0 ? ctx.wheel.slots.reduce((a, s) => a + Math.max(0, s.weight) * s.evBits, 0) / wheelWeight : 0;
  if (wheelEvValue > 40) {
    checks.push(
      blocker('G-ECO-3', `средний выход колеса ${wheelEvValue.toFixed(1)} бит на спин, предел 40`, {
        where: { file: 'content/wheel', path: 'slots' },
        fix: 'снизь вес дорогого слота или его evBits',
      })
    );
  }
  if (ctx.wheel.slots.length !== 10) {
    checks.push(
      warning('G-ECO-4', `слотов колеса ${ctx.wheel.slots.length}, в описи 10`, {
        where: { file: 'content/wheel', path: 'slots' },
      })
    );
  }
  if (!ctx.wheel.slots.some((s) => s.id === ctx.wheel.pitySlot)) {
    checks.push(
      blocker('G-ECO-8', `слот гарантии «${ctx.wheel.pitySlot}» отсутствует в колесе`, {
        where: { file: 'content/wheel', path: 'pitySlot' },
      })
    );
  }
  if (ctx.wheel.dailyCap < 1) {
    checks.push(
      blocker('G-ECO-9', 'суточный лимит спинов должен быть больше нуля', {
        where: { file: 'content/wheel', path: 'dailyCap' },
      })
    );
  }

  if (ctx.vip.power === true) {
    checks.push(
      blocker('G-ECO-5', 'допуск не может давать боевую силу', {
        where: { file: 'content/vip', path: 'power' },
        fix: 'поставь power: false',
      })
    );
  }
  for (const t of ctx.vip.tiers) {
    if (t.priceKeys <= 0) {
      checks.push(blocker('G-ECO-10', `тариф ${t.id} без цены`, { where: { file: 'content/vip', path: t.id } }));
    }
    for (const perk of t.perks) {
      if (ctx.vip.forbidden.includes(perk)) {
        checks.push(
          blocker('G-ECO-6', `тариф ${t.id} содержит запрещённый перк «${perk}»`, {
            where: { file: 'content/vip', path: t.id },
          })
        );
      }
    }
  }

  for (const e of ctx.shop.entries) {
    if (e.priceBits <= 0 && e.priceKeys <= 0) {
      checks.push(blocker('G-ECO-7', `позиция ${e.id} без цены`, { where: { file: 'content/shop', path: e.id } }));
    }
    const cosmetic = e.itemId.startsWith('art_') || e.itemId.startsWith('cos_');
    if (e.priceKeys > 0 && !cosmetic) {
      checks.push(
        blocker('G-ECO-2', `позиция ${e.id} продаёт игровое за ключи: ${e.itemId}`, {
          where: { file: 'content/shop', path: e.id },
          fix: 'ключи тратятся только на оформление и удобство',
        })
      );
    }
  }

  const split = ctx.lottery.splitFive + ctx.lottery.splitFour + ctx.lottery.splitThree;
  if (Math.abs(split - 1) > 0.0001) {
    checks.push(
      blocker('G-LOT-2', `доли банкноты в сумме ${split.toFixed(3)}, нужно 1.000`, {
        where: { file: 'content/lottery', path: 'split' },
      })
    );
  }
  if (ctx.lottery.minNumber !== 11111 || ctx.lottery.maxNumber !== 99999) {
    checks.push(
      blocker('G-LOT-1', 'диапазон банкноты должен быть 11111…99999', {
        where: { file: 'content/lottery', path: 'number' },
      })
    );
  }
  if (ctx.lottery.poolBits <= 0) {
    checks.push(
      blocker('G-LOT-3', 'призовой фонд банкноты не задан', {
        where: { file: 'content/lottery', path: 'poolBits' },
      })
    );
  }

  const tierCount = new Map<string, number>();
  for (const a of ctx.artifacts) tierCount.set(a.tier, (tierCount.get(a.tier) ?? 0) + 1);
  if (ctx.artifacts.length !== 240) {
    checks.push(info('G-CNT-6', `артефактов: ${ctx.artifacts.length} из 240`, { fix: 'реестр добирается по частям' }));
  }
  for (const a of ctx.artifacts) {
    const where = { file: 'content/artifacts', path: a.id };
    if (a.tier === 'mythic' && a.maxSupply !== 4) {
      checks.push(blocker('G-ART-2', `мифик ${a.id} имеет тираж ${a.maxSupply}, нужен 4`, { where }));
    }
    if (a.tier === 'unique' && a.maxSupply !== 1) {
      checks.push(blocker('G-ART-3', `уникальный ${a.id} имеет тираж ${a.maxSupply}, нужен 1`, { where }));
    }
    if (a.rolls < 1) checks.push(blocker('G-ART-5', `артефакт без роллов: ${a.id}`, { where }));
    if (!a.tradable) checks.push(blocker('G-ART-6', `артефакт не передаётся: ${a.id}`, { where }));
  }

  if (ctx.enemies.length < 104) {
    checks.push(info('G-CNT-1', `сущностей: ${ctx.enemies.length} из 104`, { fix: 'реестр добирается по частям' }));
  }

  const baseEnemyIds = new Set(ctx.baseEnemies.map((e) => e.id));
  for (const e of ctx.enemies) {
    if (!baseEnemyIds.has(e.id)) diff.push({ action: 'add', key: `enemy:${e.id}` });
    else {
      const b = ctx.baseEnemies.find((x) => x.id === e.id)!;
      if (JSON.stringify(b) !== JSON.stringify(e)) diff.push({ action: 'modify', key: `enemy:${e.id}` });
    }
  }
  const mergedEnemyIds = new Set(ctx.enemies.map((e) => e.id));
  for (const b of ctx.baseEnemies) {
    if (!mergedEnemyIds.has(b.id)) diff.push({ action: 'remove', key: `enemy:${b.id}` });
  }

  const baseCardIds = new Set(ctx.baseCards.map((c) => c.id));
  for (const c of ctx.cards) {
    if (!baseCardIds.has(c.id)) diff.push({ action: 'add', key: `card:${c.id}` });
    else {
      const b = ctx.baseCards.find((x) => x.id === c.id)!;
      if (JSON.stringify(b) !== JSON.stringify(c)) diff.push({ action: 'modify', key: `card:${c.id}` });
    }
  }

  const baseHeroIds = new Set(ctx.baseHeroes.map((hh) => hh.id));
  for (const hh of ctx.heroes) {
    if (!baseHeroIds.has(hh.id)) diff.push({ action: 'add', key: `hero:${hh.id}` });
    else {
      const b = ctx.baseHeroes.find((x) => x.id === hh.id)!;
      if (JSON.stringify(b) !== JSON.stringify(hh)) diff.push({ action: 'modify', key: `hero:${hh.id}` });
    }
  }

  for (const m of ctx.modes) {
    const b = ctx.baseModes.find((x) => x.id === m.id);
    if (!b) diff.push({ action: 'add', key: `mode:${m.id}` });
    else if (JSON.stringify(b) !== JSON.stringify(m)) diff.push({ action: 'modify', key: `mode:${m.id}` });
  }

  return finalize('content', pack.version, checks, diff);
}
