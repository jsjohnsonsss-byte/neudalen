export function mix32(a: number, b: number): number {
  let h = (a ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (b + 0x85ebca6b), 0xc2b2ae35) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x2545f491) >>> 0;
  h ^= h >>> 13;
  return h >>> 0;
}

export function streamSeed(runSeed: number, name: string): number {
  let h = runSeed >>> 0;
  for (let i = 0; i < name.length; i++) h = mix32(h, name.charCodeAt(i));
  return h >>> 0;
}

export function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return function (): number {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export class Rng {
  private next: () => number;

  constructor(seed: number) {
    this.next = mulberry32(seed >>> 0);
  }

  f(): number {
    return this.next();
  }

  range(a: number, b: number): number {
    return a + (b - a) * this.next();
  }

  int(a: number, b: number): number {
    return Math.floor(this.range(a, b + 1));
  }

  chance(p: number): boolean {
    return this.next() < p;
  }

  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.next() * arr.length)] as T;
  }
}

export interface Streams {
  spawn: Rng;
  loot: Rng;
  draft: Rng;
  cosmetic: Rng;
  crit: Rng;
  fx: Rng;
}

export function streams(runSeed: number): Streams {
  return {
    spawn: new Rng(streamSeed(runSeed, 'spawn')),
    loot: new Rng(streamSeed(runSeed, 'loot')),
    draft: new Rng(streamSeed(runSeed, 'draft')),
    cosmetic: new Rng(streamSeed(runSeed, 'cosmetic')),
    crit: new Rng(streamSeed(runSeed, 'crit')),
    fx: new Rng(streamSeed(runSeed, 'fx')),
  };
}
