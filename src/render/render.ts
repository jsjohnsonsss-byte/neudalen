import type { RunState } from '../sim/run';
import { ENEMY_BY_ID, HEROES, FX, PALETTES, PACK } from '../sim/content';
import { drawRig } from './rig';
import { drawSpawnFx } from './fx';
import { getSprite } from './sprites';
import type { EnemyDef, HeroDef, PaletteDef } from '../sim/types';

const FALLBACK_PAL: PaletteDef = { id: 'ash', main: '#9AA7B8', accent: '#E6EDF3', dark: '#1B2233' };

const MIN_ZOOM = 0.85;
const MAX_ZOOM = 2.2;
const ZOOM_REF_W = 420;
const ZOOM_REF_H = 760;

function paletteOf(id: string): PaletteDef {
  return PALETTES.find((p) => p.id === id) ?? FALLBACK_PAL;
}

function hash(n: number): number {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

function drawPoly(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  sides: number,
  jitter: number,
  seed: number,
  spin: number,
  tMs: number
): void {
  const n = Math.max(3, Math.round(sides));
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (spin * tMs) / 1000;
    const j = 1 + (hash(seed * 31 + i) - 0.5) * (jitter / 100);
    const px = x + Math.cos(a) * r * j;
    const py = y + Math.sin(a) * r * j;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function spriteFor(id: string): HTMLImageElement | null {
  const mode = PACK?.spriteMode?.[id];
  const url = PACK?.sprites?.[id];
  if (mode !== 'uploaded' || !url) return null;
  return getSprite(url);
}

function fxFor(def: EnemyDef) {
  const fam = FX.byFamily[def.family];
  return fam ?? FX.default;
}

export interface Camera {
  scale: number;
  ox: number;
  oy: number;
  viewW: number;
  viewH: number;
}

export function zoomFor(w: number, h: number): number {
  const raw = Math.min(w / ZOOM_REF_W, h / ZOOM_REF_H);
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, raw));
}

export function cameraFor(w: number, h: number, s: RunState): Camera {
  const scale = zoomFor(w, h);
  const viewW = w / scale;
  const viewH = h / scale;

  let cx = s.player.x - viewW / 2;
  let cy = s.player.y - viewH / 2;

  if (viewW >= s.arena.w) cx = (s.arena.w - viewW) / 2;
  else cx = Math.min(Math.max(0, cx), s.arena.w - viewW);

  if (viewH >= s.arena.h) cy = (s.arena.h - viewH) / 2;
  else cy = Math.min(Math.max(0, cy), s.arena.h - viewH);

  return { scale, ox: -cx * scale, oy: -cy * scale, viewW, viewH };
}

function heroDefOf(state: RunState): HeroDef | null {
  return HEROES.find((hh) => hh.id === state.heroId) ?? null;
}

export function draw(
  ctx: CanvasRenderingContext2D,
  s: RunState | null,
  w: number,
  h: number,
  nowMs: number
): void {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#0B0E14';
  ctx.fillRect(0, 0, w, h);

  if (!s) {
    ctx.fillStyle = 'rgba(57,255,136,0.06)';
    for (let i = 0; i < 40; i++) ctx.fillRect(0, (i / 40) * h, w, 1);
    return;
  }

  const cam = cameraFor(w, h, s);
  const left = -cam.ox / cam.scale;
  const top = -cam.oy / cam.scale;
  const right = left + cam.viewW;
  const bottom = top + cam.viewH;

  ctx.save();
  ctx.translate(cam.ox, cam.oy);
  ctx.scale(cam.scale, cam.scale);

  // сетка только в видимой области
  const step = 80;
  const gx0 = Math.floor(left / step) * step;
  const gy0 = Math.floor(top / step) * step;

  ctx.strokeStyle = 'rgba(57,255,136,0.055)';
  ctx.lineWidth = 1 / cam.scale;
  for (let gx = gx0; gx <= right; gx += step) {
    ctx.beginPath();
    ctx.moveTo(gx, top);
    ctx.lineTo(gx, bottom);
    ctx.stroke();
  }
  for (let gy = gy0; gy <= bottom; gy += step) {
    ctx.beginPath();
    ctx.moveTo(left, gy);
    ctx.lineTo(right, gy);
    ctx.stroke();
  }

  // границы арены
  ctx.strokeStyle = 'rgba(255,46,136,0.35)';
  ctx.lineWidth = 3 / cam.scale;
  ctx.strokeRect(0, 0, s.arena.w, s.arena.h);

  // подбираемое
  for (const p of s.pickups) {
    if (p.x < left - 20 || p.x > right + 20 || p.y < top - 20 || p.y > bottom + 20) continue;
    ctx.fillStyle = '#39FF88';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // снаряды
  for (const b of s.bullets) {
    if (b.x < left - 20 || b.x > right + 20 || b.y < top - 20 || b.y > bottom + 20) continue;
    ctx.fillStyle = '#FF2E88';
    ctx.beginPath();
    ctx.arc(b.x, b.y, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // враги
  for (const e of s.enemies) {
    const def = ENEMY_BY_ID.get(e.def.id) ?? e.def;
    const pad = def.radius * 3;
    if (e.x < left - pad || e.x > right + pad || e.y < top - pad || e.y > bottom + pad) continue;

    const age = s.t * 1000 - e.bornMs;
    const fx = fxFor(def);
    const progress = Math.min(1, age / Math.max(1, fx.durMs));

    const img = spriteFor(def.id);
    if (img) {
      const size = def.radius * 4;
      ctx.globalAlpha = Math.max(0.15, progress);
      ctx.drawImage(img, e.x - size / 2, e.y - size * 0.75, size, size);
      ctx.globalAlpha = 1;
    } else {
      const scaleK = 0.55 + 0.45 * progress;
      ctx.globalAlpha = Math.max(0.15, progress);
      ctx.strokeStyle = def.color;
      ctx.lineWidth = 2;
      drawPoly(ctx, e.x, e.y, def.radius * scaleK, def.form.symmetry, def.form.jitter, e.uid, def.form.spin, nowMs);
      ctx.stroke();
      if (def.form.spikes > 0) {
        for (let i = 0; i < def.form.spikes; i++) {
          const a = (i / def.form.spikes) * Math.PI * 2 + (def.form.spin * nowMs) / 1000;
          ctx.beginPath();
          ctx.moveTo(e.x + Math.cos(a) * def.radius * scaleK, e.y + Math.sin(a) * def.radius * scaleK);
          ctx.lineTo(e.x + Math.cos(a) * def.radius * 1.45 * scaleK, e.y + Math.sin(a) * def.radius * 1.45 * scaleK);
          ctx.stroke();
        }
      }
      if (e.status) {
        ctx.fillStyle = 'rgba(255,120,40,0.25)';
        ctx.fill();
      }
    }

    ctx.globalAlpha = 1;
    if (progress < 1) drawSpawnFx(ctx, fx, e.x, e.y, def.radius * 1.6, progress, def.color);

    const hpK = Math.max(0, e.hp / e.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(e.x - 16, e.y - def.radius - 13, 32, 4);
    ctx.fillStyle = hpK > 0.5 ? '#39FF88' : '#FF2E88';
    ctx.fillRect(e.x - 16, e.y - def.radius - 13, 32 * hpK, 4);
  }

  // носитель
  const hero = heroDefOf(s);
  if (hero) {
    const pal = paletteOf(hero.rig.palette);
    const img = spriteFor(hero.id);
    if (img) {
      const size = 72;
      ctx.drawImage(img, s.player.x - size / 2, s.player.y - size * 0.8, size, size);
    } else {
      drawRig(ctx, hero.rig, pal, {
        x: s.player.x,
        y: s.player.y - 10,
        scale: 1,
        tMs: nowMs,
        moving: Math.abs(s.player.x - s.player.lastX) + Math.abs(s.player.y - s.player.lastY) > 0.5,
        alpha: 1,
        flash: s.activeLeft > 0 ? 0.9 : 0,
      });
    }
  } else {
    ctx.strokeStyle = '#E6EDF3';
    ctx.lineWidth = 2;
    drawPoly(ctx, s.player.x, s.player.y, 18, 6, 8, 7, 0.5, nowMs);
    ctx.stroke();
  }

  // радиус атаки
  ctx.strokeStyle = 'rgba(57,255,136,0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(s.player.x, s.player.y, s.player.stats.range, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}
