export type Family =
  | 'malware' | 'garbage' | 'daemons' | 'threads' | 'bots'
  | 'firewall' | 'glitch' | 'cryptid' | 'admin';

export type Tier = 'trash' | 'normal' | 'elite' | 'miniboss';

export type StatKey =
  | 'hp' | 'speed' | 'dmg' | 'rate' | 'area' | 'range'
  | 'crit' | 'pickup' | 'armor' | 'luck' | 'mass' | 'regen';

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
}

export type CardCat =
  | 'weapon' | 'area' | 'mobility' | 'defense' | 'element'
  | 'economy' | 'summon' | 'control' | 'cursed' | 'ultimate';

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'mythic';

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
}

export interface MutatorDef {
  id: string;
  name: string;
  desc: string;
  weightMul: Partial<Record<CardCat, number>>;
  hpMul: number;
  speedMul: number;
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
}
