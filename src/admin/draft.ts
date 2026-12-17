import { BASE_CARDS, BASE_ENEMIES, MODES } from '../sim/content';
import { basePack, loadPublished, mergeCards, mergeEnemies, savePublished, type ContentPack } from '../content/runtime';
import { validatePack } from './validate';
import type { Report } from './report';
import type { CardDef, EnemyDef } from '../sim/types';

export class AdminDraft {
  pack: ContentPack;
  private history: ContentPack[] = [];

  constructor(pack?: ContentPack) {
    this.pack = pack ?? structuredClone(basePack());
  }

  static load(): AdminDraft {
    const published = loadPublished();
    const d = new AdminDraft(structuredClone(basePack()));
    if (published) {
      d.pack = structuredClone(published);
      d.pack.version = published.version;
    }
    return d;
  }

  merged(): { enemies: EnemyDef[]; cards: CardDef[] } {
    return {
      enemies: mergeEnemies(BASE_ENEMIES, this.pack),
      cards: mergeCards(BASE_CARDS, this.pack),
    };
  }

  patchEnemy(id: string, patch: Partial<EnemyDef>): void {
    const current = this.pack.enemies[id] ?? {};
    this.pack.enemies[id] = { ...current, ...patch };
  }

  addedEnemy(id: string): EnemyDef | null {
    return this.pack.enemiesAdded.find((e) => e.id === id) ?? null;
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
    const { enemies, cards } = this.merged();
    return validatePack(this.pack, {
      enemies,
      cards,
      modes: MODES,
      baseEnemies: BASE_ENEMIES,
      baseCards: BASE_CARDS,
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
