export interface SeasonReskin {
  family: string;
  namePrefix: string;
  palette: string;
  spawnFx: string;
  codexSkin: string;
}

export interface SeasonModifier {
  stat: string;
  op: 'add' | 'mul';
  value: number;
  when: string;
}

export interface SeasonConditions {
  durationMul: number;
  spawnMul: number;
  hpMul: number;
}

export interface SeasonReward {
  tier: 'common' | 'uncommon' | 'rare' | 'epic';
  itemId: string;
  bits: number;
}

export interface SeasonPack {
  id: string;
  index: number;
  name: string;
  tagline: string;
  weeks: number;
  currency: { id: string; name: string; icon: string; toBits: number; purchasable: false };
  reskin: SeasonReskin;
  modifiers: SeasonModifier[];
  conditions: SeasonConditions;
  rewards: SeasonReward[];
  artifacts: string[];
  backgrounds: string[];
}

interface Blueprint {
  name: string;
  tagline: string;
  family: string;
  prefix: string;
  palette: string;
  fx: string;
  stat: string;
  op: 'add' | 'mul';
  value: number;
  when: string;
  curId: string;
  curName: string;
  curIcon: string;
}

const BLUEPRINTS: Blueprint[] = [
  { name: 'Ржавый прилив', tagline: 'фаерволы обросли окалиной', family: 'firewall', prefix: 'Раковина', palette: 'rust', fx: 'rift', stat: 'armor', op: 'add', value: 0.1, when: 'terrain.rust_sea', curId: 'scale', curName: 'Окалина', curIcon: '▤' },
  { name: 'Тихая утечка', tagline: 'мусор течёт и не кончается', family: 'garbage', prefix: 'Плёнка', palette: 'ash', fx: 'dissolve', stat: 'speed', op: 'mul', value: 0.88, when: 'terrain.ash', curId: 'film', curName: 'Плёнка', curIcon: '▥' },
  { name: 'Обратный ток', tagline: 'потоки идут против течения', family: 'threads', prefix: 'Противо', palette: 'phosphor', fx: 'glitchIn', stat: 'rate', op: 'mul', value: 1.15, when: 'phase.reverse', curId: 'surge', curName: 'Всплеск', curIcon: '⌁' },
  { name: 'Стеклянный сад', tagline: 'архивные стали хрупкими', family: 'cryptid', prefix: 'Стекло', palette: 'ice', fx: 'materialize', stat: 'armor', op: 'add', value: -0.08, when: 'element.ice', curId: 'shard', curName: 'Осколок', curIcon: '◈' },
  { name: 'Ночная смена', tagline: 'боты работают вдвое', family: 'bots', prefix: 'Смена', palette: 'kinetic', fx: 'rift', stat: 'speed', op: 'mul', value: 1.12, when: 'phase.night', curId: 'shift', curName: 'Смена', curIcon: '◷' },
  { name: 'Сухой код', tagline: 'вирусы без влаги, но злее', family: 'malware', prefix: 'Сухой', palette: 'fire', fx: 'glitchOut', stat: 'dmg', op: 'mul', value: 1.1, when: 'element.fire', curId: 'dust', curName: 'Пыль', curIcon: '▪' },
  { name: 'Сигнал извне', tagline: 'демоны слышат друг друга', family: 'daemons', prefix: 'Отклик', palette: 'signal', fx: 'materialize', stat: 'rate', op: 'mul', value: 1.1, when: 'terrain.static', curId: 'ping', curName: 'Отклик', curIcon: '◎' },
  { name: 'Пустой канал', tagline: 'глюки множатся в тишине', family: 'glitch', prefix: 'Пустой', palette: 'void', fx: 'glitchIn', stat: 'crit', op: 'add', value: 0.05, when: 'phase.silent', curId: 'hollow', curName: 'Пустота', curIcon: '○' },
  { name: 'Медленный разряд', tagline: 'всё движется, но вполсилы', family: 'firewall', prefix: 'Разряд', palette: 'volt', fx: 'rift', stat: 'speed', op: 'mul', value: 0.92, when: 'terrain.circuit', curId: 'charge', curName: 'Задержка', curIcon: '⚡' },
  { name: 'Плотный слой', tagline: 'мусор сбивается в блоки', family: 'garbage', prefix: 'Блок', palette: 'rust', fx: 'dissolve', stat: 'hp', op: 'mul', value: 1.18, when: 'terrain.rust_sea', curId: 'mass', curName: 'Масса', curIcon: '▦' },

  { name: 'Ледяная кромка', tagline: 'фаерволы держат лёд', family: 'firewall', prefix: 'Наледь', palette: 'ice', fx: 'rift', stat: 'armor', op: 'add', value: 0.12, when: 'element.ice', curId: 'rime', curName: 'Иней', curIcon: '❄' },
  { name: 'Тихий архив', tagline: 'архивные выходят реже, но злее', family: 'cryptid', prefix: 'Немой', palette: 'ash', fx: 'materialize', stat: 'dmg', op: 'mul', value: 1.12, when: 'phase.silent', curId: 'index', curName: 'Индекс', curIcon: '▤' },
  { name: 'Живая статика', tagline: 'сигнал бьёт по площади', family: 'daemons', prefix: 'Статика', palette: 'signal', fx: 'glitchIn', stat: 'area', op: 'mul', value: 1.15, when: 'terrain.static', curId: 'spark', curName: 'Искра', curIcon: '✦' },
  { name: 'Ржавая вода', tagline: 'потоки ускоряются на ржавчине', family: 'threads', prefix: 'Поток', palette: 'rust', fx: 'glitchIn', stat: 'speed', op: 'mul', value: 1.14, when: 'terrain.rust_sea', curId: 'flow', curName: 'Течение', curIcon: '⌇' },
  { name: 'Избыток света', tagline: 'тьма сжимается', family: 'glitch', prefix: 'Свет', palette: 'volt', fx: 'materialize', stat: 'range', op: 'mul', value: 1.2, when: 'phase.light', curId: 'glow', curName: 'Отблеск', curIcon: '☀' },
  { name: 'Молчание ядра', tagline: 'админы теряют щит', family: 'admin', prefix: 'Тихий', palette: 'ash', fx: 'materialize', stat: 'armor', op: 'add', value: -0.15, when: 'tag.boss', curId: 'hush', curName: 'Молчание', curIcon: '▪' },
  { name: 'Быстрый контур', tagline: 'всё ускоряется вместе с тобой', family: 'bots', prefix: 'Быстрый', palette: 'phosphor', fx: 'rift', stat: 'speed', op: 'mul', value: 1.2, when: 'phase.flow', curId: 'pace', curName: 'Темп', curIcon: '»' },
  { name: 'Вирусный сад', tagline: 'вирусы делятся чаще', family: 'malware', prefix: 'Сад', palette: 'bio', fx: 'glitchOut', stat: 'rate', op: 'mul', value: 1.08, when: 'element.bio', curId: 'seed', curName: 'Побег', curIcon: '❋' },
  { name: 'Тяжёлый грунт', tagline: 'оболочка прочнее, шаг тяжелее', family: 'garbage', prefix: 'Грунт', palette: 'rust', fx: 'dissolve', stat: 'hp', op: 'mul', value: 1.25, when: 'terrain.rust_sea', curId: 'clod', curName: 'Ком', curIcon: '▩' },
  { name: 'Режущий сигнал', tagline: 'криты чаще на всех', family: 'daemons', prefix: 'Режущий', palette: 'signal', fx: 'glitchIn', stat: 'crit', op: 'add', value: 0.07, when: 'terrain.static', curId: 'edge', curName: 'Кромка', curIcon: '⌐' },

  { name: 'Полый коридор', tagline: 'мусор перекрывает проходы', family: 'garbage', prefix: 'Коридор', palette: 'void', fx: 'dissolve', stat: 'speed', op: 'mul', value: 0.9, when: 'terrain.void_rift', curId: 'gap', curName: 'Зазор', curIcon: '▭' },
  { name: 'Дедлок', tagline: 'потоки не отпускают', family: 'threads', prefix: 'Стоп', palette: 'phosphor', fx: 'glitchIn', stat: 'rate', op: 'mul', value: 0.9, when: 'phase.lock', curId: 'hold', curName: 'Задержка', curIcon: '⏸' },
  { name: 'Открытый порт', tagline: 'боты стреляют чаще', family: 'bots', prefix: 'Порт', palette: 'kinetic', fx: 'materialize', stat: 'rate', op: 'mul', value: 1.12, when: 'terrain.circuit', curId: 'link', curName: 'Канал', curIcon: '⌸' },
  { name: 'Слабый хеш', tagline: 'фаерволы пропускают', family: 'firewall', prefix: 'Слабый', palette: 'ash', fx: 'rift', stat: 'armor', op: 'add', value: -0.1, when: 'phase.open', curId: 'hash', curName: 'Хеш', curIcon: '⌗' },
  { name: 'Глубокий индекс', tagline: 'архивные копят силу', family: 'cryptid', prefix: 'Глубокий', palette: 'ice', fx: 'materialize', stat: 'dmg', op: 'mul', value: 1.15, when: 'terrain.ice_field', curId: 'deep', curName: 'Глубина', curIcon: '▽' },
  { name: 'Разряд в пыли', tagline: 'глюки бьют с задержкой', family: 'glitch', prefix: 'Пыльный', palette: 'rust', fx: 'glitchOut', stat: 'dmg', op: 'mul', value: 1.12, when: 'terrain.ash', curId: 'soot', curName: 'Сажа', curIcon: '●' },
  { name: 'Права выше', tagline: 'админы правят арену', family: 'admin', prefix: 'Старший', palette: 'signal', fx: 'materialize', stat: 'area', op: 'mul', value: 1.1, when: 'tag.boss', curId: 'rank', curName: 'Чин', curIcon: '▣' },
  { name: 'Мягкая защита', tagline: 'броня ниже, скорость выше', family: 'bots', prefix: 'Мягкий', palette: 'phosphor', fx: 'rift', stat: 'armor', op: 'add', value: -0.12, when: 'phase.flow', curId: 'soft', curName: 'Мягкость', curIcon: '◌' },
  { name: 'Излишек', tagline: 'вирусы переполняют границы', family: 'malware', prefix: 'Лишний', palette: 'fire', fx: 'glitchIn', stat: 'hp', op: 'mul', value: 0.9, when: 'element.fire', curId: 'spill', curName: 'Излишек', curIcon: '≈' },
  { name: 'Финальный срез', tagline: 'все семейства сдвинуты', family: 'admin', prefix: 'Финал', palette: 'void', fx: 'materialize', stat: 'dmg', op: 'mul', value: 1.2, when: 'phase.final', curId: 'crown', curName: 'Венец', curIcon: '★' },
];

const REWARD_KINDS: { tier: SeasonReward['tier']; prefix: string; bits: number }[] = [
  { tier: 'common', prefix: 'trail', bits: 200 },
  { tier: 'common', prefix: 'plate', bits: 240 },
  { tier: 'uncommon', prefix: 'aura', bits: 600 },
  { tier: 'uncommon', prefix: 'filter', bits: 700 },
  { tier: 'rare', prefix: 'spawnfx', bits: 1600 },
  { tier: 'rare', prefix: 'pet', bits: 1900 },
  { tier: 'epic', prefix: 'pose', bits: 4200 },
  { tier: 'epic', prefix: 'nameplate', bits: 4800 },
];

function slug(name: string, index: number): string {
  return `s${String(index).padStart(2, '0')}`;
}

export function buildSeasonPacks(): SeasonPack[] {
  return BLUEPRINTS.map((b, i) => {
    const index = i + 1;
    const id = slug(b.name, index);
    const rewards: SeasonReward[] = REWARD_KINDS.map((r, k) => ({
      tier: r.tier,
      itemId: `cos_${r.prefix}_${id}_${k + 1}`,
      bits: Math.round(r.bits * (1 + index * 0.02)),
    }));

    return {
      id,
      index,
      name: b.name,
      tagline: b.tagline,
      weeks: 8,
      currency: {
        id: `${b.curId}_${index}`,
        name: `${b.curName} ${index}`,
        icon: b.curIcon,
        toBits: 100,
        purchasable: false,
      },
      reskin: {
        family: b.family,
        namePrefix: b.prefix,
        palette: b.palette,
        spawnFx: b.fx,
        codexSkin: `skin_${b.palette}`,
      },
      modifiers: [{ stat: b.stat, op: b.op, value: b.value, when: b.when }],
      conditions: {
        durationMul: 1 + (index % 3) * 0.05,
        spawnMul: 1 + ((index + 1) % 4) * 0.08,
        hpMul: 1 + (index % 5) * 0.06,
      },
      rewards,
      artifacts: [`art_${id}_1`, `art_${id}_2`, `art_${id}_3`],
      backgrounds: [`bg_${b.palette}_01`, `bg_${b.palette}_02`],
    };
  });
}

export const SEASON_PACKS: SeasonPack[] = buildSeasonPacks();

const WEEK_MS = 7 * 24 * 3600 * 1000;
const SEASON_MS = 8 * WEEK_MS;
const BREAK_MS = WEEK_MS;

export interface SeasonWindow {
  pack: SeasonPack;
  startAt: number;
  endAt: number;
  breakUntil: number;
  isBreak: boolean;
}

export function seasonWindowAt(at: number, packs: SeasonPack[] = SEASON_PACKS): SeasonWindow {
  const total = packs.length;
  if (total === 0) {
    return {
      pack: {
        id: 's00',
        index: 0,
        name: 'пусто',
        tagline: '',
        weeks: 8,
        currency: { id: 'none', name: 'нет', icon: '·', toBits: 1, purchasable: false },
        reskin: { family: 'malware', namePrefix: '', palette: 'ash', spawnFx: 'fade', codexSkin: 'skin_ash' },
        modifiers: [],
        conditions: { durationMul: 1, spawnMul: 1, hpMul: 1 },
        rewards: [],
        artifacts: [],
        backgrounds: [],
      },
      startAt: at,
      endAt: at + SEASON_MS,
      breakUntil: at + SEASON_MS + BREAK_MS,
      isBreak: false,
    };
  }

  const cycle = SEASON_MS + BREAK_MS;
  const spot = ((at % (cycle * total)) + cycle * total) % (cycle * total);
  const slot = Math.floor(spot / cycle);
  const inside = spot - slot * cycle;
  const pack = packs[slot % total]!;
  const startAt = at - inside;

  return {
    pack,
    startAt,
    endAt: startAt + SEASON_MS,
    breakUntil: startAt + SEASON_MS + BREAK_MS,
    isBreak: inside >= SEASON_MS,
  };
}

export function seasonDaysLeftAt(at: number, packs: SeasonPack[] = SEASON_PACKS): number {
  const w = seasonWindowAt(at, packs);
  if (w.isBreak) return Math.ceil((w.breakUntil - at) / (24 * 3600 * 1000));
  return Math.ceil((w.endAt - at) / (24 * 3600 * 1000));
}

export function packById(id: string, packs: SeasonPack[] = SEASON_PACKS): SeasonPack | null {
  return packs.find((p) => p.id === id) ?? null;
}

export function packConditionsSummary(p: SeasonPack): string {
  return [
    `длительность ×${p.conditions.durationMul.toFixed(2)}`,
    `плотность ×${p.conditions.spawnMul.toFixed(2)}`,
    `оболочка врагов ×${p.conditions.hpMul.toFixed(2)}`,
  ].join(' · ');
}

export function validateSeasonPacks(packs: SeasonPack[] = SEASON_PACKS): string[] {
  const errs: string[] = [];
  if (packs.length !== 30) errs.push(`сезонов: ${packs.length} из 30`);

  const ids = new Set<string>();
  const currencies = new Set<string>();

  for (const p of packs) {
    if (ids.has(p.id)) errs.push(`дубль сезона: ${p.id}`);
    ids.add(p.id);

    if (currencies.has(p.currency.id)) errs.push(`дубль валюты: ${p.currency.id}`);
    currencies.add(p.currency.id);

    if (p.currency.purchasable) errs.push(`валюта сезона ${p.id} помечена платной`);
    if (p.currency.toBits <= 0) errs.push(`сезон ${p.id}: курс обмена ≤ 0`);
    if (p.weeks !== 8) errs.push(`сезон ${p.id}: недель ${p.weeks}, нужно 8`);
    if (p.modifiers.length === 0) errs.push(`сезон ${p.id}: нет модификаторов`);
    if (p.rewards.length === 0) errs.push(`сезон ${p.id}: нет наград`);
    if (p.artifacts.length !== 3) errs.push(`сезон ${p.id}: артефактов ${p.artifacts.length}, нужно 3`);
    if (p.backgrounds.length < 1) errs.push(`сезон ${p.id}: нет фонов`);

    for (const m of p.modifiers) {
      if (m.op !== 'add' && m.op !== 'mul') errs.push(`сезон ${p.id}: неизвестная операция ${m.op}`);
      if (!Number.isFinite(m.value)) errs.push(`сезон ${p.id}: нечисловое значение модификатора`);
    }

    for (const r of p.rewards) {
      if (r.bits <= 0) errs.push(`сезон ${p.id}: награда без бит`);
      if (!r.itemId.startsWith('cos_')) errs.push(`сезон ${p.id}: награда не косметика (${r.itemId})`);
    }
  }

  return errs;
}
