import type { CardDef, EnemyDef, HeroDef, ModeDef } from '../sim/types';
import type { ContentPack } from '../content/runtime';
import { heroPower } from '../sim/heroes';
import { blocker, finalize, info, warning, type Check, type DiffEntry, type Report } from './report';

const ID_RE = /^[a-z0-9_]{3,32}$/;
const STAT_KEYS = new Set([
  'hp', 'speed', 'dmg', 'rate', 'area', 'range',
  'crit', 'pickup', 'armor', 'luck', 'mass', 'regen',
]);
const RARITIES = new Set(['common', 'uncommon', 'rare', 'epic', 'mythic']);

export interface ValidateCtx {
  enemies: EnemyDef[];
  cards: CardDef[];
  heroes: HeroDef[];
  modes: ModeDef[];
  baseEnemies: EnemyDef[];
  baseCards: CardDef[];
  baseHeroes: HeroDef[];
}

export function validatePack(pack: ContentPack, ctx: ValidateCtx): Report {
  const checks: Check[] = [];
  const diff: DiffEntry[] = [];

  for (const e of ctx.enemies) {
    const where = { file: 'content/enemies', path: e.id };
    if (!ID_RE.test(e.id)) {
      checks.push(blocker('S-ID', `идентификатор недопустим: «${e.id}»`, { where, fix: 'латиница, цифры и подчёркивание, 3–32 знака' }));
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
  }

  const ids = new Set<string>();
  for (const e of ctx.enemies) {
    if (ids.has(e.id)) checks.push(blocker('S-DUP', `дубль идентификатора: ${e.id}`, { where: { file: 'content/enemies', path: e.id } }));
    ids.add(e.id);
  }

  for (const c of ctx.cards) {
    const where = { file: 'content/cards', path: c.id };
    if (!ID_RE.test(c.id)) checks.push(blocker('S-ID', `идентификатор карты недопустим: «${c.id}»`, { where }));
    if (!RARITIES.has(c.rarity)) checks.push(blocker('S-RARITY', `неизвестная редкость: ${c.rarity}`, { where }));
    if (!Number.isInteger(c.stack) || c.stack < 1) checks.push(blocker('S-STACK', `stack должен быть ≥ 1: ${c.stack}`, { where }));
    if (!Number.isFinite(c.weight) || c.weight < 0) checks.push(blocker('S-WEIGHT', `вес не может быть отрицательным: ${c.weight}`, { where }));
    for (const o of c.ops) {
      if (!STAT_KEYS.has(String(o.stat))) {
        checks.push(blocker('G-REF-02', `карта меняет неизвестный стат «${String(o.stat)}»`, { where, fix: 'выбери стат из реестра характеристик' }));
      }
      if (!Number.isFinite(o.value)) checks.push(blocker('S-VALUE', `нечисловое значение эффекта в ${c.id}`, { where }));
    }
  }

  for (const hh of ctx.heroes) {
    const where = { file: 'content/heroes', path: hh.id };
    if (!ID_RE.test(hh.id)) checks.push(blocker('S-ID', `идентификатор носителя недопустим: «${hh.id}»`, { where }));
    if (ids.has(hh.id)) checks.push(blocker('S-DUP', `дубль идентификатора: ${hh.id}`, { where }));
    ids.add(hh.id);
    for (const k of Object.keys(hh.stats) as (keyof typeof hh.stats)[]) {
      if (!Number.isFinite(hh.stats[k])) checks.push(blocker('S-VALUE', `носитель ${hh.id}: нечисловой стат «${String(k)}»`, { where }));
    }
    if (!hh.rig || !hh.rig.palette) checks.push(blocker('G-REF-04', `носитель ${hh.id} без палитры рига`, { where }));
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
    if (min > 0 && max / min > 1.18) {
      checks.push(
        warning('G-HERO-1', `бюджет носителей разъехался: ${(max / min).toFixed(2)} (предел 1.18)`, {
          where: { file: 'content/heroes', path: 'все' },
          fix: 'подтяни статы слабого или ослабь сильного, чтобы отношение не превышало 1.18',
        })
      );
    }
  }

  for (const m of ctx.modes) {
    for (const id of m.enemyPool) {
      if (!ids.has(id)) {
        checks.push(
          blocker('G-REF-01', `режим «${m.name}» ссылается на несуществующего врага «${id}»`, {
            where: { file: 'content/modes', path: m.id },
            fix: 'создай сущность с таким id или убери её из пула',
            impact: `затронет режим ${m.id}`,
          })
        );
      }
    }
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
        checks.push(blocker('G-REF-03', `матрица ссылается на неизвестный элемент «${b}»`, { where: { file: 'content/matrix', path: `${a}.${b}` } }));
      }
      if (!Number.isFinite(v) || v < 0.5 || v > 2) {
        checks.push(blocker('S-MATRIX', `множитель ${a}→${b} вне 0.5…2.0: ${String(v)}`, { where: { file: 'content/matrix', path: `${a}.${b}` } }));
      }
    }
  }

  const modIds = new Set<string>();
  for (const rule of pack.modifiers) {
    const where = { file: 'content/modifiers', path: rule.id };
    if (!rule.id || !ID_RE.test(rule.id)) checks.push(blocker('S-ID', `идентификатор правила недопустим: «${rule.id}»`, { where }));
    if (modIds.has(rule.id)) checks.push(blocker('S-DUP', `дубль правила: ${rule.id}`, { where }));
    modIds.add(rule.id);
    if (Object.keys(rule.when).length === 0) {
      checks.push(warning('G-MOD-1', `правило «${rule.id}» без условий применится ко всем`, { where, fix: 'добавь хотя бы одно условие' }));
    }
    if (rule.apply.length === 0) checks.push(blocker('G-MOD-2', `правило «${rule.id}» ничего не меняет`, { where }));
    for (const a of rule.apply) {
      if (!STAT_KEYS.has(String(a.stat))) {
        checks.push(blocker('G-REF-02', `правило «${rule.id}» меняет неизвестный стат «${String(a.stat)}»`, { where }));
      }
      if (!Number.isFinite(a.value)) checks.push(blocker('S-VALUE', `нечисловое значение в правиле «${rule.id}»`, { where }));
    }
  }

  if (ctx.enemies.length < 104) {
    checks.push(info('G-CNT-1', `сущностей в описи: ${ctx.enemies.length} из 104`, { fix: 'реестр добирается по частям, на публикацию не влияет' }));
  }
  if (ctx.cards.length < 150) {
    checks.push(info('G-CNT-2', `карт в описи: ${ctx.cards.length} из 150`, { fix: 'реестр добирается по частям, на публикацию не влияет' }));
  }
  if (ctx.heroes.length < 50) {
    checks.push(info('G-CNT-3', `носителей в описи: ${ctx.heroes.length} из 50`, { fix: 'реестр добирается по частям, на публикацию не влияет' }));
  }

  const baseIds = new Set(ctx.baseEnemies.map((e) => e.id));
  for (const e of ctx.enemies) {
    if (!baseIds.has(e.id)) diff.push({ action: 'add', key: `enemy:${e.id}` });
    else {
      const b = ctx.baseEnemies.find((x) => x.id === e.id)!;
      if (JSON.stringify(b) !== JSON.stringify(e)) diff.push({ action: 'modify', key: `enemy:${e.id}` });
    }
  }
  const mergedIds = new Set(ctx.enemies.map((e) => e.id));
  for (const b of ctx.baseEnemies) {
    if (!mergedIds.has(b.id)) diff.push({ action: 'remove', key: `enemy:${b.id}` });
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

  return finalize('content', pack.version, checks, diff);
}
