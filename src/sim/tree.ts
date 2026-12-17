import type {
  CardDef, HeroDef, ModOp, StatKey, TreeBranchTpl,
  TreeNode, TreeNodeType, TreeTemplate, TreeLane,
} from './types';

const LEAF_WORDS = ['нажим', 'плотность', 'сдвиг', 'сцепка', 'ток', 'прижим', 'разгон', 'вес', 'запас', 'упор'];
const MOD_WORDS = ['жила', 'срез', 'контур', 'метка', 'прошивка', 'сцепление', 'обвод', 'канал', 'накат', 'оценка'];
const CARD_WORDS = ['запись', 'выписка', 'строка', 'фрагмент', 'лист', 'таблица', 'опись', 'реестр', 'список', 'перечень'];
const HERO_WORDS = ['носитель', 'сосуд', 'вместилище', 'форма', 'каркас', 'слепок', 'плоть', 'оболочка', 'воплощение', 'сосуд'];
const CROSS_WORDS = ['развилка', 'переход', 'стык', 'узел', 'поворот', 'шлюз', 'перелаз', 'мост', 'перегиб', 'разлом'];
const CAP_WORDS = ['вершина', 'остриё', 'предел', 'итог', 'замок', 'гребень', 'зубец', 'стержень', 'основа', 'венец'];

const ICONS: Record<TreeNodeType, string> = {
  leaf: '·', mod: '⬡', card: '▤', hero: '☖', cross: '✕', capstone: '★',
};

const STAT_NAME: Record<StatKey, string> = {
  hp: 'Оболочка', speed: 'Ход', dmg: 'Урон', rate: 'Частота', area: 'Площадь',
  range: 'Радиус', crit: 'Разрыв', pickup: 'Сбор', armor: 'Броня',
  luck: 'Удача', mass: 'Масса', regen: 'Восстановление',
};

function h(s: string): number {
  let x = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    x ^= s.charCodeAt(i);
    x = Math.imul(x, 16777619) >>> 0;
  }
  return x >>> 0;
}

function capWord(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function nodeId(branch: string, tier: number, lane: TreeLane, pos: number): string {
  return `tr_${branch}_${tier}${lane}${pos}`;
}

export function costOf(tpl: TreeTemplate, tier: number, lane: TreeLane): number {
  return Math.max(1, Math.round(tpl.baseCost * Math.pow(tpl.costGrowth, tier - 1) * tpl.laneCostMul[lane]));
}

function wordFor(type: TreeNodeType, seed: string): string {
  const n = h(seed);
  if (type === 'leaf') return LEAF_WORDS[n % LEAF_WORDS.length]!;
  if (type === 'mod') return MOD_WORDS[n % MOD_WORDS.length]!;
  if (type === 'card') return CARD_WORDS[n % CARD_WORDS.length]!;
  if (type === 'hero') return HERO_WORDS[n % HERO_WORDS.length]!;
  if (type === 'cross') return CROSS_WORDS[n % CROSS_WORDS.length]!;
  return CAP_WORDS[n % CAP_WORDS.length]!;
}

function nodeName(br: TreeBranchTpl, tier: number, lane: TreeLane, pos: number, type: TreeNodeType): string {
  const seed = `${br.id}:${tier}:${lane}:${pos}:${type}`;
  return `${capWord(wordFor(type, seed))} · ${br.name}`;
}

function nodeDesc(br: TreeBranchTpl, type: TreeNodeType): string {
  if (type === 'leaf') return `${STAT_NAME[br.stat]} выше.`;
  if (type === 'mod') return `Метка ветви «${br.name}».`;
  if (type === 'card') return 'Открывает запись в колоде.';
  if (type === 'hero') return 'Открывает носителя.';
  if (type === 'cross') return 'Открывает следующий ярус.';
  return 'Вершина ветви. Правило усилено.';
}

function nodeOps(br: TreeBranchTpl, tier: number, type: TreeNodeType, tpl: TreeTemplate): ModOp[] {
  if (type === 'leaf') {
    const value = 1 + (tpl.leafMul - 1) * (1 + 0.1 * (tier - 1));
    return [{ stat: br.stat, op: 'mul', value: Number(value.toFixed(4)) }];
  }
  if (type === 'mod') return [{ stat: br.stat, op: 'mul', value: 1.02 }];
  if (type === 'cross') return tpl.crossBonus.map((o) => ({ ...o }));
  if (type === 'capstone') return [{ stat: br.stat, op: 'mul', value: tpl.capstoneMul }];
  return [];
}

function laneRequires(branch: string, tier: number, lane: TreeLane, pos: number): string[] {
  if (pos === 1) return tier === 1 ? [] : [nodeId(branch, tier - 1, 'X', 0)];
  return [nodeId(branch, tier, lane, pos - 1)];
}

export interface TreeData {
  nodes: Map<string, TreeNode>;
  byBranch: Map<string, TreeNode[]>;
  template: TreeTemplate;
}

function heroIdFor(heroes: readonly HeroDef[], archetype: string, index: number): string {
  const list = heroes.filter((hh) => hh.archetype === archetype).sort((a, b) => a.index - b.index);
  const pick = list[index - 1] ?? list[0];
  return pick?.id ?? '';
}

export function buildTree(
  tpl: TreeTemplate,
  cards: readonly CardDef[],
  heroes: readonly HeroDef[]
): TreeData {
  const nodes = new Map<string, TreeNode>();
  const byBranch = new Map<string, TreeNode[]>();

  for (const br of tpl.branches) {
    const list: TreeNode[] = [];
    const pool = cards
      .filter((c) => !c.ult && br.cats.includes(c.cat))
      .map((c) => c.id)
      .sort();

    for (let tier = 1; tier <= 10; tier++) {
      const lanes: Array<'A' | 'B' | 'C'> = ['A', 'B', 'C'];

      for (const lane of lanes) {
        const types = tpl.lanes[lane];
        for (let i = 0; i < types.length; i++) {
          const pos = i + 1;
          let type: TreeNodeType = types[i]!;

          if (lane === 'C' && pos === 3) {
            if (tier === tpl.special.capstoneTier) type = 'capstone';
            else if (tier === tpl.special.heroTier) type = 'hero';
            else type = 'card';
          }
          if (type === 'card' && pool.length === 0) type = 'mod';

          const id = nodeId(br.id, tier, lane, pos);
          const node: TreeNode = {
            id,
            branch: br.id,
            tier,
            lane,
            pos,
            type,
            name: nodeName(br, tier, lane, pos, type),
            icon: ICONS[type],
            cost: costOf(tpl, tier, lane),
            requires: laneRequires(br.id, tier, lane, pos),
            ops: nodeOps(br, tier, type, tpl),
            desc: nodeDesc(br, type),
          };

          if (type === 'card' && pool.length > 0) {
            node.cardId = pool[h(`${id}:card`) % pool.length];
          }
          if (type === 'hero') {
            const hid = heroIdFor(heroes, br.archetype, tpl.heroIndex);
            if (hid) node.heroId = hid;
          }
          if (type === 'mod') {
            node.modifiers = ['el_fire_affinity'];
            node.tags = [`branch.${br.id}`];
          }
          if (type === 'capstone') {
            node.tags = [`capstone.${br.id}`];
          }

          nodes.set(id, node);
          list.push(node);
        }
      }

      const xId = nodeId(br.id, tier, 'X', 0);
      const prevX = tier === 1 ? [] : [nodeId(br.id, tier - 1, 'X', 0)];
      const xNode: TreeNode = {
        id: xId,
        branch: br.id,
        tier,
        lane: 'X',
        pos: 0,
        type: 'cross',
        name: nodeName(br, tier, 'X', 0, 'cross'),
        icon: ICONS.cross,
        cost: costOf(tpl, tier, 'X'),
        requires: prevX,
        ops: tpl.crossBonus.map((o) => ({ ...o })),
        desc: 'Открывает следующий ярус.',
      };
      nodes.set(xId, xNode);
      list.push(xNode);
    }

    byBranch.set(br.id, list);
  }

  return { nodes, byBranch, template: tpl };
}

export function canBuy(node: TreeNode, owned: Set<string>): boolean {
  if (owned.has(node.id)) return false;
  return node.requires.every((r) => owned.has(r));
}

export function treeBonusOps(tree: TreeData, owned: Set<string>): ModOp[] {
  const ops: ModOp[] = [];
  for (const id of owned) {
    const node = tree.nodes.get(id);
    if (!node) continue;
    for (const o of node.ops) ops.push(o);
  }
  return ops;
}

export function treeUnlocks(tree: TreeData, owned: Set<string>): { cards: string[]; heroes: string[] } {
  const cards: string[] = [];
  const heroes: string[] = [];
  for (const id of owned) {
    const node = tree.nodes.get(id);
    if (!node) continue;
    if (node.cardId) cards.push(node.cardId);
    if (node.heroId) heroes.push(node.heroId);
  }
  return { cards, heroes };
}

export function openTier(tree: TreeData, owned: Set<string>): number {
  let open = 1;
  for (let t = 1; t <= 10; t++) {
    let reached = false;
    for (const [, list] of tree.byBranch) {
      const first = list[0];
      if (first && owned.has(nodeId(first.branch, t, 'X', 0))) reached = true;
    }
    if (reached) open = Math.min(10, t + 1);
    else break;
  }
  return open;
}

export function tierNodes(tree: TreeData, branch: string, tier: number): TreeNode[] {
  const list = tree.byBranch.get(branch) ?? [];
  return list.filter((n) => n.tier === tier);
}

export function nodesByLane(tree: TreeData, branch: string, tier: number): Record<TreeLane, TreeNode[]> {
  const out: Record<TreeLane, TreeNode[]> = { A: [], B: [], C: [], X: [] };
  for (const n of tierNodes(tree, branch, tier)) out[n.lane].push(n);
  for (const k of ['A', 'B', 'C'] as TreeLane[]) out[k].sort((a, b) => a.pos - b.pos);
  return out;
}

export interface TreeProgress {
  total: number;
  owned: number;
  rank: number;
  nextRankAt: number;
  branch: Record<string, { owned: number; total: number; capstone: boolean }>;
}

export function progressOf(tree: TreeData, owned: Set<string>): TreeProgress {
  const branch: Record<string, { owned: number; total: number; capstone: boolean }> = {};
  for (const [id, list] of tree.byBranch) {
    let count = 0;
    let capstone = false;
    for (const n of list) {
      if (owned.has(n.id)) {
        count += 1;
        if (n.type === 'capstone') capstone = true;
      }
    }
    branch[id] = { owned: count, total: list.length, capstone };
  }
  const totalNodes = tree.nodes.size;
  const rank = Math.min(40, Math.floor(owned.size / 25) + 1);
  return {
    total: totalNodes,
    owned: owned.size,
    rank,
    nextRankAt: Math.min(totalNodes, rank * 25),
    branch,
  };
}

export interface TreeGuide {
  line: string;
  highlight: string[];
}

export function guideLine(tree: TreeData, owned: Set<string>, archetype: string): TreeGuide {
  const br = tree.template.branches.find((b) => b.archetype === archetype);
  if (!br) return { line: 'Проводник: ветвь не выбрана.', highlight: [] };
  const tier = openTier(tree, owned);
  const candidates = tierNodes(tree, br.id, tier)
    .filter((n) => canBuy(n, owned))
    .sort((a, b) => a.cost - b.cost)
    .slice(0, 3);

  if (candidates.length === 0) {
    return { line: `Проводник: ветвь «${br.name}» ждёт перехода.`, highlight: [] };
  }
  return {
    line: `Проводник: ветвь «${br.name}» ближе к твоему носителю.`,
    highlight: candidates.map((n) => n.id),
  };
}

export function describeOps(node: TreeNode): string {
  if (node.ops.length === 0) {
    if (node.cardId) return 'запись в колоде';
    if (node.heroId) return 'носитель';
    return '—';
  }
  return node.ops
    .map((o) => {
      const name = STAT_NAME[o.stat];
      if (o.op === 'mul') return `${name} ×${o.value.toFixed(2)}`;
      const sign = o.value >= 0 ? '+' : '';
      return `${name} ${sign}${o.value}`;
    })
    .join(' · ');
}

export function respecRefund(node: TreeNode, boughtAt: number | undefined, now: number): number {
  if (!boughtAt) return Math.floor(node.cost * 0.7);
  const day = 24 * 3600 * 1000;
  if (now - boughtAt < day) return node.cost;
  return Math.floor(node.cost * 0.7);
}

export function respecBlockers(tree: TreeData, owned: Set<string>, id: string): string[] {
  const blocked = new Set<string>([id]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const ownedId of owned) {
      if (blocked.has(ownedId)) continue;
      const node = tree.nodes.get(ownedId);
      if (!node) continue;
      if (node.requires.some((r) => blocked.has(r))) {
        blocked.add(ownedId);
        changed = true;
      }
    }
  }
  blocked.delete(id);
  return Array.from(blocked);
}

export interface Silhouette {
  id: string;
  lane: TreeLane;
  icon: string;
  hint: string;
}

export function silhouettes(tree: TreeData, branch: string, owned: Set<string>): Silhouette[] {
  const tier = Math.min(10, openTier(tree, owned) + 1);
  const lanes = nodesByLane(tree, branch, tier);
  const out: Silhouette[] = [];
  for (const lane of ['A', 'B', 'C'] as TreeLane[]) {
    const first = lanes[lane][0];
    if (!first) continue;
    out.push({
      id: first.id,
      lane,
      icon: '?',
      hint: tree.template.silentHint[first.type] ?? '?',
    });
  }
  return out;
}
