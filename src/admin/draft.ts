import { BASE_CARDS, BASE_ENEMIES, HEROES, MODES } from '../sim/content';
import {
  ARCHETYPES, RAW_HEROES, basePack, loadPublished, mergeCards, mergeEnemies, mergeHeroes,
  savePublished, type ContentPack,
} from '../content/runtime';
import { resolveHero } from '../sim/heroes';
import { validatePack } from './validate';
import type { Report } from './report';
import type { CardDef, CodexEntry, EnemyDef, HeroDef } from '../sim/types';

const CODEX_LINES = 'neudalen.codex.lines';

interface LS {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

function ls(): LS | null {
  const g = globalThis as unknown as { localStorage?: LS };
  return g.localStorage ?? null;
}

export class AdminDraft {
  pack: ContentPack;
  codexLines: Record<string, [string, string]>;
  private history: ContentPack[] = [];

  constructor(pack?: ContentPack, codexLines?: Record<string, [string, string]>) {
    this.pack = pack ?? structuredClone(basePack());
    this.codexLines = codexLines ?? {};
  }

  static load(): AdminDraft {
    const published = loadPublished();
    const d = new AdminDraft(structuredClone(basePack()));
    if (published) {
      d.pack = structuredClone(published);
    }
    try {
      const raw = ls()?.getItem(CODEX_LINES);
      if (raw) d.codexLines = JSON.parse(raw) as Record<string, [string, string]>;
    } catch {
      d.codexLines = {};
    }
    return d;
  }

  private saveCodex(): void {
    try {
      ls()?.setItem(CODEX_LINES, JSON.stringify(this.codexLines));
    } catch {
      /* канал недоступен */
    }
  }

  setCodexLine(id: string, index: 0 | 1, value: string): void {
    const entry: CodexEntry | undefined = undefined;
    void entry;
    const cur = this.codexLines[id] ?? ['', ''];
    cur[index] = value;
    this.codexLines[id] = cur;
    this.saveCodex();
  }

  merged(): { enemies: EnemyDef[]; cards: CardDef[]; heroes: HeroDef[] } {
    return {
      enemies: mergeEnemies(BASE_ENEMIES, this.pack),
      cards: mergeCards(BASE_CARDS, this.pack),
      heroes: mergeHeroes(
        RAW_HEROES.map((rh) => resolveHero(rh, ARCHETYPES.find((a) => a.id === rh.archetype))),
        this.pack
      ),
    };
  }

  patchEnemy(id: string, patch: Partial<EnemyDef>): void {
    const current = this.pack.enemies[id] ?? {};
    this.pack.enemies[id] = { ...current, ...patch };
  }

  addEnemy(def: EnemyDef): void {
    const merged = this.merged().enemies;
    if (merged.some((e) => e.id === def.id)) {
      this.pack.enemies[def.id] = { ...def };
      return;
    }
    this.pack.enemiesAdded.push(def);
  }

  removeEnemy(id: string): void {
    this.pack.enemiesAdded = this.pack.enemiesAdded.filter((e) => e.id !== id);
    delete this.pack.enemies[id];
  }

  patchCard(id: string, patch: Partial<CardDef>): void {
    const current = this.pack.cards[id] ?? {};
    this.pack.cards[id] = { ...current, ...patch };
  }

  addCard(def: CardDef): void {
    const merged = this.merged().cards;
    if (merged.some((c) => c.id === def.id)) {
      this.pack.cards[def.id] = { ...def };
      return;
    }
    this.pack.cardsAdded.push(def);
  }

  patchHero(id: string, patch: Partial<HeroDef>): void {
    const current = this.pack.heroes[id] ?? {};
    this.pack.heroes[id] = { ...current, ...patch };
  }

  addHero(def: HeroDef): void {
    const merged = this.merged().heroes;
    if (merged.some((hh) => hh.id === def.id)) {
      this.pack.heroes[def.id] = { ...def };
      return;
    }
    this.pack.heroesAdded.push(def);
  }

  setMatrixValue(attacker: string, target: string, value: number): void {
    const row = this.pack.matrix.vs[attacker] ?? {};
    row[target] = value;
    this.pack.matrix.vs[attacker] = row;
  }

  setSprite(id: string, dataUrl: string | null): void {
    if (dataUrl) {
      this.pack.sprites[id] = dataUrl;
      this.pack.spriteMode[id] = 'uploaded';
    } else {
      delete this.pack.sprites[id];
      this.pack.spriteMode[id] = 'procedural';
    }
  }

  validate(): Report {
    const { enemies, cards, heroes } = this.merged();
    return validatePack(this.pack, {
      enemies,
      cards,
      heroes,
      modes: MODES,
      baseEnemies: BASE_ENEMIES,
      baseCards: BASE_CARDS,
      baseHeroes: HEROES,
    });
  }

  publish(): { ok: boolean; report: Report } {
    const report = this.validate();
    if (!report.ok) return { ok: false, report };
    this.history.push(structuredClone(this.pack));
    if (this.history.length > 10) this.history.shift();
    this.pack.version += 1;
    this.pack.publishedAt = Date.now();
    savePublished(this.pack);
    return { ok: true, report };
  }

  rollback(): boolean {
    const prev = this.history.pop();
    if (!prev) return false;
    this.pack = prev;
    savePublished(this.pack);
    return true;
  }

  canRollback(): boolean {
    return this.history.length > 0;
  }
}
