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
  weaponId?: string;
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
  weaponId?: string;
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

export type WeaponKind = 'arc' | 'thrust' | 'beam' | 'orbit' | 'chain' | 'burst';

export interface WeaponAnim {
  kind: WeaponKind;
  color: string;
  swingMs: number;
  radius: number;
  thickness: number;
  trail: boolean;
}

export interface WeaponDef {
  id: string;
  name: string;
  archetype: string;
  rarity: Rarity;
  kind: WeaponKind;
  dmgMul: number;
  rateMul: number;
  rangeMul: number;
  areaMul: number;
  targets: number;
  chain: number;
  resonanceTags: string[];
  anim: WeaponAnim;
  icon: string;
  lore: [string, string];
}

export interface AmpTemplate {
  simple: { id: string; name: string; levels: number; dmgStep: number; fallbackBits: number };
  special: {
    id: string;
    name: string;
    levels: number;
    dmgStep: number;
    chainStep: number;
    fallbackBits: number;
  };
  chest: { eliteChance: number; bossChance: number; doubleChance: number };
}

export interface LightParams {
  topWidth: number;
  bottomWidth: number;
  topAlpha: number;
  midAlpha: number;
  bottomAlpha: number;
  washAlpha: number;
  washSize: number;
  poolAlpha: number;
  poolSize: number;
  floorY: number;
  figureH: number;
  figureMax: number;
  figureMin: number;
  lampGlow: number;
  vignette: number;
}

export interface LightingSet {
  profile: LightParams;
  battle: LightParams;
}

export interface StrikeFx {
  kind: WeaponKind;
  color: string;
  x: number;
  y: number;
  angle: number;
  radius: number;
  thickness: number;
  durMs: number;
  born: number;
  targets: { x: number; y: number }[];
}

export type LootKind = 'amp' | 'special' | 'bits' | 'impulse';

export interface LootDrop {
  kind: LootKind;
  weaponId: string;
  level: number;
  amount: number;
  text: string;
}

export type RewardType =
  | 'bits' | 'keys' | 'impulse' | 'status' | 'card'
  | 'hero' | 'cosmetic' | 'fx' | 'art' | 'title' | 'spin';

export interface Reward {
  type: RewardType;
  amount?: number;
  id?: string;
}

export type AchievementKind = 'chain' | 'secret' | 'milestone';

export interface AchievementDef {
  id: string;
  category: string;
  chain: string;
  index: number;
  name: string;
  hidden: boolean;
  stat: string;
  gte: number;
  rewards: Reward[];
  requires: string[];
  hint: string;
  rewardBits: number;
  kind: AchievementKind;
}

export interface AchievementCategoryTpl {
  id: string;
  name: string;
  stat: string;
  count: number;
  steps: number[];
  base: number;
  growth: number;
  words: string[];
  hidden: boolean;
  hint: string;
  rewards: Reward[];
  rewardBits: number;
}

export interface AchievementSecretTpl {
  id: string;
  name: string;
  stat: string;
  gte: number;
  rewards: Reward[];
  hint: string;
  rewardBits: number;
}

export interface AchievementMilestoneTpl {
  id: string;
  name: string;
  chapter: number;
  rewards: Reward[];
  hint: string;
  rewardBits: number;
}

export interface AchievementTemplate {
  categories: AchievementCategoryTpl[];
  hidden: AchievementSecretTpl[];
  secrets: AchievementSecretTpl[];
  milestones: AchievementMilestoneTpl[];
  words: Record<string, string[]>;
  defaults: Record<string, unknown>;
}

export interface StatusDef {
  id: string;
  rank: number;
  cluster: string;
  index: number;
  name: string;
  stat: string;
  gte: number;
  frame: string;
  condition: Record<string, unknown>;
  visibleIn: string[];
  hint: string;
}

export interface StatusStepTpl {
  id: string;
  name: string;
  gte: number;
  words: string[];
  hint: string;
}

export interface StatusClusterTpl {
  id: string;
  name: string;
  steps: (number | StatusStepTpl)[];
  stat: string;
  base: number;
  growth: number;
  words: string[];
}

export interface StatusRankTpl {
  rank: number;
  name: string;
  visibleIn: string[];
  clusters: StatusClusterTpl[];
}

export interface StatusTemplate {
  ranks: StatusRankTpl[];
  words: Record<string, string[]>;
  defaults: Record<string, unknown>;
}

export interface ArtifactTierRow {
  tier: Rarity;
  weight: number;
  itemId: string;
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
  rollPool: Record<string, (string | number)[]>;
  lore: [string, string];
}

export interface ArtifactTierTpl {
  tier: Rarity;
  count: number;
  maxSupply: number | null;
  dropWeight: number;
  rolls: number;
}

export interface ArtifactFamilyTpl {
  id: string;
  slot: string;
  renderer: string;
}

export interface ArtifactTemplate {
  tiers: ArtifactTierTpl[];
  families: ArtifactFamilyTpl[];
  pre: string[];
  post: string[];
  rollPool: Record<string, (string | number)[]>;
  loreOne: string[];
  loreTwo: string[];
}

export interface ArtifactDrop {
  bossId: string;
  firstKill: Rarity;
  pityAfter: number;
  table: ArtifactTierRow[];
}

export type WheelPrizeType = 'bits' | 'keys' | 'item' | 'vip' | 'impulse';

export interface WheelSlot {
  id: string;
  weight: number;
  type: WheelPrizeType;
  amount: number;
  itemId: string;
  hours: number;
  evBits: number;
  label: string;
}

export interface WheelDef {
  id: string;
  name: string;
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
  name: string;
  hours: number;
  priceKeys: number;
  priceBits: number;
  perks: string[];
}

export interface VipDef {
  power: boolean;
  forbidden: string[];
  tiers: VipTier[];
}

export interface ShopEntry {
  id: string;
  name: string;
  itemId: string;
  section: string;
  priceBits: number;
  priceKeys: number;
  limitPerDay: number;
  rotateEveryDays: number;
  weight: number;
}

export interface ShopDef {
  entries: ShopEntry[];
  dailyDiscount: number;
  rotationDays: number;
  maxPerSection: number;
  sections: string[];
}

export interface LotteryDef {
  minNumber: number;
  maxNumber: number;
  adsPerTicket: number;
  runsPerTicket: number;
  dailyCap: number;
  weeklyCap: number;
  splitFive: number;
  splitFour: number;
  splitThree: number;
  poolBits: number;
  drawWeekday: number;
  drawHourUtc: number;
  npcTickets: number;
  reserveShare: number;
}
