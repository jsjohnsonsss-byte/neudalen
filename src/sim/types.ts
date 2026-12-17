export type Family =
  | 'malware' | 'garbage' | 'daemons' | 'threads' | 'bots'
  | 'firewall' | 'glitch' | 'cryptid' | 'admin';

export type Tier = 'trash' | 'normal' | 'elite' | 'miniboss';

export type StatKey =
  | 'hp' | 'speed' | 'dmg' | 'rate' | 'area' | 'range'
  | 'crit' | 'pickup' | 'armor' | 'luck' | 'mass' | 'regen';

export type BehaviorId =
  | 'seek_direct' | 'seek_slow' | 'dash_burst' | 'hop' | 'patrol'
  | 'turret' | 'ambush' | 'kite' | 'hazard' | 'support'
  | 'spawner' | 'splitter';

export interface EnemyForm {
  symmetry: number;
  jitter: number;
  spikes: number;
  spin: number;
}

export interface EnemyDef {
  id: string;
  name: string;
  family: Family;
  tier: Tier;
  hp: number;
  speed: number;
  dmg: number;
  radius: number;
  xp: number;
  bits: number;
  tags: string[];
  color: string;
  form: EnemyForm;
  behavior?: BehaviorId;
}

export type CardCat =
  | 'weapon' | 'area' | 'mobility' | 'defense' | 'element'
  | 'economy' | 'summon' | 'control' | 'cursed' | 'ultimate';

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'mythic' | 'unique';

export interface ModOp {
  stat: StatKey;
  op: 'add' | 'mul';
  value: number;
}

export interface StatusOnHit {
  id: string;
  chance: number;
  value: number;
  durationMs: number;
}

export interface CardDef {
  id: string;
  name: string;
  cat: CardCat;
  rarity: Rarity;
  stack: number;
  weight: number;
  minLevel: number;
  desc: string;
  tags: string[];
  ops: ModOp[];
  statusOnHit?: StatusOnHit;
  ult?: boolean;
  default?: boolean;
}

export interface MutatorDef {
  id: string;
  name: string;
  desc: string;
  weightMul: Partial<Record<CardCat, number>>;
  hpMul: number;
  speedMul: number;
}

export type ModeNet = 'none' | 'seed' | 'pass';

export type WinType = 'extract' | 'survive' | 'score' | 'boss' | 'records';

export interface ModeReward {
  bits?: number;
  impulse?: number;
  card?: string;
  hero?: string;
  artTier?: Rarity;
}

export interface ModeDef {
  id: string;
  name: string;
  durationSec: number;
  winSec: number;
  spawnCurve: [number, number][];
  maxConcurrent: number;
  enemyPool: string[];
  modeMult: number;
  mutatorChance: number;
  net?: ModeNet;
  unlock?: { chapter: number };
  win?: { type: WinType; value?: number };
  leaderboard?: 'none' | 'daily' | 'weekly' | 'all';
  ghost?: 'none' | 'replay' | 'bot';
  rewards?: { first?: ModeReward; repeat?: ModeReward };
  tags?: string[];
}

export type AttackKind =
  | 'zone' | 'projectile' | 'beam' | 'summon'
  | 'debuff' | 'arena' | 'self' | 'melee';

export interface AttackDef {
  id: string;
  name: string;
  kind: AttackKind;
  dmg: number;
  radius: number;
  count: number;
  telegraphMs: number;
  cooldownMs: number;
  params: Record<string, number | string>;
}

export type ArenaMod = 'flicker' | 'shrink' | 'ice' | 'reverse' | 'deform' | 'clean' | 'dark';

export interface BossPhase {
  hpFraction: number;
  attacks: string[];
  arenaMod: ArenaMod | null;
}

export interface BossDef {
  id: string;
  name: string;
  chapter: number;
  family: Family;
  hp: number;
  radius: number;
  color: string;
  form: EnemyForm;
  phases: BossPhase[];
  weakPoint: { zone: string; windowMs: number; multiplier: number };
  telegraph: { windupMs: number; vfx: string };
  reward: { items: string[]; bits: number; unlocks: string[] };
  intro: [string, string];
}

export interface CodexEntry {
  id: string;
  number: string;
  title: string;
  family: Family;
  kind: 'enemy' | 'boss';
  lines: [string, string];
  unlock: { type: 'kills' | 'mode' | 'archive' | 'story'; value: number | string };
  color: string;
  form: EnemyForm;
}

export interface HeroStats {
  hp: number;
  speed: number;
  dmg: number;
  rate: number;
  area: number;
  range: number;
  crit: number;
  pickup: number;
  armor: number;
  luck: number;
  mass: number;
  regen: number;
}

export interface ArchetypeDef {
  id: string;
  name: string;
  note: string;
  stats: HeroStats;
}

export interface RigParams {
  head: 'hex' | 'dot' | 'ring' | 'poly';
  torso: 'taper' | 'block' | 'thin';
  core: 'ring' | 'dot' | 'broken';
  limbs: number;
  palette: string;
  height: number;
  shoulders: number;
  cape: boolean;
  sway: number;
  stride: number;
  bob: number;
}

export interface PaletteDef {
  id: string;
  main: string;
  accent: string;
  dark: string;
}

export interface PassiveDef {
  id: string;
  note: string;
  ops?: ModOp[];
  rerolls?: number;
  offers?: number;
}

export interface ActiveDef {
  id: string;
  name: string;
  cooldownSec: number;
  durationSec: number;
  ops: ModOp[];
  instant?: 'reroll';
  note: string;
}

export interface HeroMul {
  hp?: number;
  speed?: number;
  dmg?: number;
  rate?: number;
  area?: number;
  range?: number;
  crit?: number;
  pickup?: number;
  armor?: number;
  luck?: number;
  mass?: number;
  regen?: number;
}

export interface HeroDef {
  id: string;
  name: string;
  archetype: string;
  index: number;
  rarity: Rarity;
  unlock: { type: 'default' | 'achievement' | 'shop' | 'season' | 'clan' | 'mythic' };
  tag: string;
  mul: HeroMul;
  stats: HeroStats;
  passive: PassiveDef;
  activeId: string;
  startItem: string;
  rig: RigParams;
  lore: [string, string];
}

export type FxRenderer =
  | 'glitchIn' | 'glitchOut' | 'rift'
  | 'materialize' | 'bootUp' | 'dissolve' | 'fade';

export interface FxDef {
  renderer: FxRenderer;
  durMs: number;
  params: Record<string, number | string>;
}

export interface FxSet {
  default: FxDef;
  byFamily: Partial<Record<Family, FxDef>>;
  hero: FxDef;
  boss: FxDef;
  despawn: FxDef;
  lowFx: FxDef;
}

export type TreeLane = 'A' | 'B' | 'C' | 'X';

export type TreeNodeType = 'leaf' | 'mod' | 'card' | 'hero' | 'cross' | 'capstone';

export interface TreeNode {
  id: string;
  branch: string;
  tier: number;
  lane: TreeLane;
  pos: number;
  type: TreeNodeType;
  name: string;
  icon: string;
  cost: number;
  requires: string[];
  ops: ModOp[];
  modifiers?: string[];
  tags?: string[];
  cardId?: string;
  heroId?: string;
  desc: string;
}

export interface TreeBranchTpl {
  id: string;
  name: string;
  icon: string;
  stat: StatKey;
  archetype: string;
  cats: CardCat[];
}

export interface TreeTemplate {
  branches: TreeBranchTpl[];
  lanes: Record<'A' | 'B' | 'C', TreeNodeType[]>;
  laneCostMul: Record<TreeLane, number>;
  baseCost: number;
  costGrowth: number;
  leafMul: number;
  capstoneMul: number;
  crossBonus: ModOp[];
  heroIndex: number;
  special: { heroTier: number; capstoneTier: number };
  silentHint: Record<TreeNodeType, string>;
}

export type SilentKind = 'record' | 'choose' | 'rest';

export type CampaignNodeKind = 'battle' | 'elite' | 'boss' | 'silent';

export interface CampaignNode {
  id: string;
  kind: CampaignNodeKind;
  title: string;
  line: string;
  mode?: string;
  boss?: string;
  silent?: SilentKind;
  target?: number;
  reward?: ModeReward;
}

export interface CampaignChapter {
  id: string;
  index: number;
  name: string;
  nodes: CampaignNode[];
  unlockMode?: string;
}

export interface EndingDef {
  key: string;
  title: string;
  line: string;
  status: string;
  fx?: string;
  unlockMode?: string;
}

export interface CampaignData {
  chapters: CampaignChapter[];
  endings: EndingDef[];
}

export type RewardType =
  | 'bits' | 'keys' | 'impulse' | 'status'
  | 'card' | 'hero' | 'artTier' | 'spin';

export interface Reward {
  type: RewardType;
  amount?: number;
  id?: string;
  tier?: Rarity;
}

export interface AchievementDef {
  id: string;
  category: string;
  chain: string;
  index: number;
  name: string;
  hidden: boolean;
  hint?: string;
  stat: string;
  gte: number;
  rewards: Reward[];
}

export interface StatusDef {
  id: string;
  rank: number;
  cluster: string;
  index: number;
  name: string;
  frame: string;
  visibleIn: string[];
  stat: string;
  gte: number;
  rewardBits: number;
}

export type WheelSlotType = 'bits' | 'keys' | 'impulse' | 'item' | 'vip' | 'spin';

export interface WheelSlot {
  id: string;
  weight: number;
  type: WheelSlotType;
  amount: number;
  itemId?: string;
  hours: number;
  evBits: number;
}

export interface WheelDef {
  dailyCap: number;
  freeSpins: number;
  adSpins: number;
  cooldownMin: number;
  pitySlot: string;
  pityAfter: number;
  slots: WheelSlot[];
}

export interface VipTier {
  id: string;
  hours: number;
  priceKeys: number;
  perks: string[];
}

export interface VipDef {
  tiers: VipTier[];
  power: boolean;
  forbidden: string[];
}

export type ShopSection = 'склад' | 'магазин' | 'день' | 'витрина';

export interface ShopEntry {
  id: string;
  section: ShopSection;
  itemId: string;
  priceBits: number;
  priceKeys: number;
  limitPerDay: number;
  rotateEveryDays: number;
}

export interface ShopDef {
  entries: ShopEntry[];
  pricesByTier: Record<string, number>;
  dailyDiscount: number;
}

export interface ArtifactDef {
  id: string;
  name: string;
  family: string;
  tier: Rarity;
  slot: string;
  renderer: string;
  maxSupply: number | null;
  tradable: boolean;
  provenance: boolean;
  dropWeight: number;
  rolls: number;
  rollPool: Record<string, (number | string)[]>;
  lore: [string, string];
}

export interface ArtifactTierRow {
  tier: Rarity;
  weight: number;
  itemId: string;
}

export interface ArtifactDrop {
  bossId: string;
  firstKill: Rarity | null;
  pityAfter: number;
  table: ArtifactTierRow[];
}

export interface LotteryDef {
  minNumber: number;
  maxNumber: number;
  adsPerTicket: number;
  runsPerTicket: number;
  dailyCap: number;
  weeklyCap: number;
  poolBits: number;
  splitFive: number;
  splitFour: number;
  splitThree: number;
  drawWeekday: number;
  drawHourUtc: number;
  npcTickets: number;
}

export interface AchievementTemplate {
  categories: {
    id: string;
    name: string;
    stat: string;
    base: number;
    growth: number;
    step: number;
    rewardBits: number;
    statusEvery: number;
    words: string[];
  }[];
  hidden: { id: string; name: string; hint: string; stat: string; gte: number; rewardBits: number }[];
  milestones: { chapter: number; name: string; rewardBits: number }[];
}

export interface StatusTemplate {
  ranks: { rank: number; title: string; frame: string; visibleIn: string[] }[];
  clusters: { id: string; name: string; stat: string; base: number; growth: number; words: string[] }[];
}

export interface ArtifactTemplate {
  tiers: { tier: Rarity; count: number; maxSupply: number | null; rolls: number; dropWeight: number }[];
  families: { id: string; name: string; slot: string; renderer: string }[];
  pre: string[];
  post: string[];
  rollPool: Record<string, (number | string)[]>;
  loreOne: string[];
  loreTwo: string[];
}
