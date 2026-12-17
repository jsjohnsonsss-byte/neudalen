import { BASE_CARDS, BASE_ENEMIES, BASE_MODES, BASE_CAMPAIGN, HEROES, MODES } from '../sim/content';
import {
  ARCHETYPES, RAW_HEROES, basePack, loadPublished, mergeCampaign, mergeCards,
  mergeEnemies, mergeHeroes, mergeModes, savePublished, type ContentPack,
} from '../content/runtime';
import { resolveHero } from '../sim/heroes';
import { validatePack } from './validate';
import type { Report } from './report';
import type {
  CampaignChapter, CampaignData, CampaignNode, CardDef, EnemyDef, HeroDef, ModeDef,
} from '../sim/types';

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
    if (published) d.pack = structuredClone(published);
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
    const cur = this.codexLines[id] ?? ['', ''];
    cur[index] = value;
    this.codexLines[id] = cur;
    this.saveCodex();
  }

  merged(): { enemies: EnemyDef[]; cards: CardDef[]; heroes: HeroDef[]; modes: ModeDef[] } {
    return {
      enemies: mergeEnemies(BASE_ENEMIES, this.pack),
      cards: mergeCards(BASE_CARDS, this.pack),
      heroes: mergeHeroes(
        RAW_HEROES.map((rh) => resolveHero(rh, ARCHETYPES.find((a) => a.id === rh.archetype))),
        this.pack
      ),
      modes: mergeModes(BASE_MODES, this.pack),
    };
  }

  campaign(): CampaignData {
    return mergeCampaign(BASE_CAMPAIGN, this.pack);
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

  patchHero(id: string, patch: Partial<HeroDef>): void {
    const current = this.pack.heroes[id] ?? {};
    this.pack.heroes[id] = { ...current, ...patch };
  }

  patchMode(id: string, patch: Partial<ModeDef>): void {
    const current = this.pack.modes[id] ?? {};
    this.pack.modes[id] = { ...current, ...patch };
  }

  private ensureCampaign(): CampaignData {
    if (!this.pack.campaign) this.pack.campaign = JSON.parse(JSON.stringify(BASE_CAMPAIGN)) as CampaignData;
    return this.pack.campaign;
  }

  patchChapter(index: number, patch: Partial<CampaignChapter>): void {
    const data = this.ensureCampaign();
    const ch = data.chapters.find((c) => c.index === index);
    if (!ch) return;
    Object.assign(ch, patch);
  }

  patchNode(chapterIndex: number, nodeId: string, patch: Partial<CampaignNode>): void {
    const data = this.ensureCampaign();
    const ch = data.chapters.find((c) => c.index === chapterIndex);
    if (!ch) return;
    const node = ch.nodes.find((n) => n.id === nodeId);
    if (!node) return;
    Object.assign(node, patch);
  }

  addNode(chapterIndex: number): void {
    const data = this.ensureCampaign();
    const ch = data.chapters.find((c) => c.index === chapterIndex);
    if (!ch) return;
    ch.nodes.push({
      id: `${ch.id}_n${ch.nodes.length + 1}_${Math.random().toString(36).slice(2, 6)}`,
      kind: 'battle',
      title: 'Новый узел',
      line: 'Описание узла.',
      mode: 'flow',
      reward: { bits: 40 },
    });
  }

  removeNode(chapterIndex: number, nodeId: string): void {
    const data = this.ensureCampaign();
    const ch = data.chapters.find((c) => c.index === chapterIndex);
    if (!ch) return;
    ch.nodes = ch.nodes.filter((n) => n.id !== nodeId);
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
    const { enemies, cards, heroes, modes } = this.merged();
    return validatePack(this.pack, {
      enemies,
      cards,
      heroes,
      modes,
      campaign: this.campaign(),
      baseEnemies: BASE_ENEMIES,
      baseCards: BASE_CARDS,
      baseHeroes: HEROES,
      baseModes: MODES,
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
