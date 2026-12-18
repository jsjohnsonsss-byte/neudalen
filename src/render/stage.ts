import lightJson from '../content/lighting.json';
import type { LightParams, LightingSet } from '../sim/types';

const KEY = 'neudalen.lighting.v1';

interface LS {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

function ls(): LS | null {
  const g = globalThis as unknown as { localStorage?: LS };
  return g.localStorage ?? null;
}

export const BASE_LIGHT = lightJson as unknown as LightingSet;

function merge(base: LightParams, o: unknown): LightParams {
  if (!o || typeof o !== 'object') return { ...base };
  const src = o as Record<string, unknown>;
  const out: LightParams = { ...base };
  for (const k of Object.keys(base) as (keyof LightParams)[]) {
    const v = src[k];
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  }
  return out;
}

export function loadLighting(): LightingSet {
  const store = ls();
  if (!store) return { profile: { ...BASE_LIGHT.profile }, battle: { ...BASE_LIGHT.battle } };
  try {
    const s = store.getItem(KEY);
    if (!s) return { profile: { ...BASE_LIGHT.profile }, battle: { ...BASE_LIGHT.battle } };
    const p = JSON.parse(s) as { profile?: unknown; battle?: unknown };
    return {
      profile: merge(BASE_LIGHT.profile, p.profile),
      battle: merge(BASE_LIGHT.battle, p.battle),
    };
  } catch {
    return { profile: { ...BASE_LIGHT.profile }, battle: { ...BASE_LIGHT.battle } };
  }
}

export function saveLighting(set: LightingSet): void {
  try {
    ls()?.setItem(KEY, JSON.stringify(set));
  } catch {
    /* канал недоступен */
  }
}

export const LIGHTING = loadLighting();

export function lightLabel(key: keyof LightParams): string {
  const map: Record<keyof LightParams, string> = {
    topWidth: 'ширина луча сверху',
    bottomWidth: 'ширина луча у пола',
    topAlpha: 'яркость у лампы',
    midAlpha: 'яркость середины',
    bottomAlpha: 'яркость у пола',
    washAlpha: 'засветка фигуры',
    washSize: 'размер засветки',
    poolAlpha: 'пятно на подиуме',
    poolSize: 'размер пятна',
    floorY: 'линия пола',
    figureH: 'высота фигуры',
    figureMax: 'масштаб максимум',
    figureMin: 'масштаб минимум',
    lampGlow: 'свечение лампы',
    vignette: 'затемнение краёв',
  };
  return map[key] ?? key;
}

export function lightRange(key: keyof LightParams): [number, number] {
  if (key === 'swingSafe') return [0, 1];
  if (key === 'floorY' || key === 'figureH' || key === 'washSize' || key === 'poolSize') return [0.3, 0.98];
  if (key === 'figureMax' || key === 'figureMin') return [0.8, 3];
  if (key === 'topWidth' || key === 'bottomWidth') return [0.2, 2.4];
  return [0, 0.5];
}

export interface StageOpts {
  w: number;
  h: number;
  light: LightParams;
  floorY: number;
  figureH: number;
  drawFigure: (ctx: CanvasRenderingContext2D, cx: number, floorY: number, scale: number) => void;
  drawBackFx?: (ctx: CanvasRenderingContext2D, cx: number, y: number) => void;
  drawFrontFx?: (ctx: CanvasRenderingContext2D, cx: number, y: number) => void;
  nick?: string;
}

export function drawStage(g: CanvasRenderingContext2D, o: StageOpts): void {
  const { w, h, light } = o;
  const cx = w / 2;

  const base = g.createLinearGradient(0, 0, 0, h);
  base.addColorStop(0, 'rgba(70,240,144,.05)');
  base.addColorStop(1, 'rgba(6,8,13,0)');
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);

  const figureH = o.figureH;
  const topW = figureH * light.topWidth;
  const bottomW = figureH * light.bottomWidth;

  const beam = g.createLinearGradient(0, 0, 0, o.floorY);
  beam.addColorStop(0, `rgba(232,238,246,${light.topAlpha})`);
  beam.addColorStop(0.55, `rgba(232,238,246,${light.midAlpha})`);
  beam.addColorStop(1, `rgba(232,238,246,${light.bottomAlpha})`);
  g.fillStyle = beam;
  g.beginPath();
  g.moveTo(cx - topW / 2, 0);
  g.lineTo(cx + topW / 2, 0);
  g.lineTo(cx + bottomW / 2, o.floorY);
  g.lineTo(cx - bottomW / 2, o.floorY);
  g.closePath();
  g.fill();

  if (light.lampGlow > 0) {
    const lamp = g.createRadialGradient(cx, 0, 2, cx, 0, bottomW * 0.8);
    lamp.addColorStop(0, `rgba(232,238,246,${light.lampGlow})`);
    lamp.addColorStop(1, 'rgba(232,238,246,0)');
    g.fillStyle = lamp;
    g.beginPath();
    g.ellipse(cx, 0, bottomW * 0.8, bottomW * 0.42, 0, 0, Math.PI * 2);
    g.fill();
  }

  if (light.poolAlpha > 0) {
    const pool = g.createRadialGradient(cx, o.floorY, 4, cx, o.floorY, bottomW * light.poolSize);
    pool.addColorStop(0, `rgba(232,238,246,${light.poolAlpha})`);
    pool.addColorStop(0.6, 'rgba(70,240,144,.05)');
    pool.addColorStop(1, 'rgba(6,8,13,0)');
    g.fillStyle = pool;
    g.beginPath();
    g.ellipse(cx, o.floorY, bottomW * light.poolSize, 14, 0, 0, Math.PI * 2);
    g.fill();
  }

  g.strokeStyle = 'rgba(30,42,58,.95)';
  g.lineWidth = 1;
  g.beginPath();
  g.ellipse(cx, o.floorY, Math.min(w * 0.3, 96), 14, 0, 0, Math.PI * 2);
  g.stroke();

  if (o.drawBackFx) o.drawBackFx(g, cx, o.floorY);

  const scale = Math.max(light.figureMin, Math.min(light.figureMax, figureH / 62));
  o.drawFigure(g, cx, o.floorY - 2, scale);

  // засветка поверх фигуры — свет проходит по телу
  if (light.washAlpha > 0) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    const wash = g.createRadialGradient(
      cx,
      o.floorY - figureH * 0.78,
      3,
      cx,
      o.floorY - figureH * 0.5,
      figureH * light.washSize
    );
    wash.addColorStop(0, `rgba(232,238,246,${light.washAlpha})`);
    wash.addColorStop(0.45, `rgba(232,238,246,${(light.washAlpha * 0.3).toFixed(3)})`);
    wash.addColorStop(1, 'rgba(232,238,246,0)');
    g.fillStyle = wash;
    g.fillRect(cx - bottomW, o.floorY - figureH * 1.2, bottomW * 2, figureH * 1.5);
    g.restore();
  }

  if (o.drawFrontFx) o.drawFrontFx(g, cx, o.floorY);

  if (o.nick) {
    g.globalAlpha = 0.9;
    g.fillStyle = '#8494A9';
    g.font = '600 10px ui-monospace, monospace';
    g.textAlign = 'center';
    g.fillText(o.nick, cx, o.floorY + 28);
    g.textAlign = 'start';
    g.globalAlpha = 1;
  }

  if (light.vignette > 0) {
    const vg = g.createRadialGradient(cx, h * 0.45, Math.min(w, h) * 0.3, cx, h * 0.5, Math.max(w, h) * 0.78);
    vg.addColorStop(0, 'rgba(6,8,13,0)');
    vg.addColorStop(1, `rgba(6,8,13,${light.vignette})`);
    g.fillStyle = vg;
    g.fillRect(0, 0, w, h);
  }
}
