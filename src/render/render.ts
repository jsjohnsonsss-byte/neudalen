import type { RunState } from '../sim/run';
import { ENEMY_BY_ID, HEROES, FX, PALETTES, PACK, MODE_BY_ID } from '../sim/content';
import { reskinColor } from '../sim/seasonRuntime';
import { drawRig } from './rig';
import { drawSpawnFx } from './fx';
import { getSprite } from './sprites';
import type { VisualState } from './visual';
import type { EnemyDef, HeroDef, PaletteDef } from '../sim/types';

const FALLBACK_PAL: PaletteDef = { id: 'ash', main: '#9AA7B8', accent: '#E6EDF3', dark: '#1B2233' };

const MIN_ZOOM = 0.85;
const MAX_ZOOM = 2.2;
const ZOOM_REF_W = 420;
const ZOOM_REF_H = 760;

export interface Shake {
  x: number;
  y: number;
}

export const NO_SHAKE: Shake = { x: 0, y: 0 };

function paletteOf(id: string): PaletteDef {
  return PALETTES.find((p) => p.id === id) ?? FALLBACK_PAL;
}

function enemyColor(def: EnemyDef): string {
  return reskinColor(def.family) ?? def.color;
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

  let cx: number;
  let cy: number;

  if (viewW >= s.arena.w) cx = (s.arena.w - viewW) / 2;
  else cx = Math.min(Math.max(0, s.player.x - viewW / 2), s.arena.w - viewW);

  if (viewH >= s.arena.h) cy = (s.arena.h - viewH) / 2;
  else cy = Math.min(Math.max(0, s.player.y - viewH / 2), s.arena.h - viewH);

  return { scale, ox: -cx * scale, oy: -cy * scale, viewW, viewH };
}

function heroDefOf(state: RunState): HeroDef | null {
  return HEROES.find((hh) => hh.id === state.heroId) ?? null;
}

function drawBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#0B0E14';
  ctx.fillRect(0, 0, w, h);

  const grad = ctx.createRadialGradient(
    w / 2,
    h / 2,
    Math.min(w, h) * 0.15,
    w / 2,
    h / 2,
    Math.max(w, h) * 0.9
  );
  grad.addColorStop(0, 'rgba(57,255,136,0.035)');
  grad.addColorStop(0.6, 'rgba(57,255,136,0.012)');
  grad.addColorStop(1, 'rgba(11,14,20,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
}

function drawArenaFrame(ctx: CanvasRenderingContext2D, s: RunState, scale: number): void {
  const pulse = 0.35 + 0.08 * Math.sin(s.t * 2.4);
  ctx.strokeStyle = `rgba(255,46,136,${pulse.toFixed(3)})`;
  ctx.lineWidth = 3 / scale;
  ctx.strokeRect(0, 0, s.arena.w, s.arena.h);

  ctx.strokeStyle = 'rgba(255,46,136,0.14)';
  ctx.lineWidth = 12 / scale;
  ctx.strokeRect(-6, -6, s.arena.w + 12, s.arena.h + 12);
}

export function draw(
  ctx: CanvasRenderingContext2D,
  s: RunState | null,
  w: number,
  h: number,
  nowMs: number,
  visual: VisualState | null,
  shake: Shake = NO_SHAKE
): void {
  ctx.clearRect(0, 0, w, h);
  drawBackdrop(ctx, w, h);

  if (!s) return;

  const cam = cameraFor(w, h, s);

  ctx.save();
  ctx.translate(cam.ox + shake.x, cam.oy + shake.y);
  ctx.scale(cam.scale, cam.scale);

  const left = -cam.ox / cam.scale - 60;
  const top = -cam.oy / cam.scale - 60;
  const right = left + cam.viewW + 120;
  const bottom = top + cam.viewH + 120;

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

  drawArenaFrame(ctx, s, cam.scale);

  for (const p of s.pickups) {
    if (p.x < left || p.x > right || p.y < top || p.y > bottom) continue;
    ctx.fillStyle = 'rgba(57,255,136,0.85)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(57,255,136,0.18)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const b of s.bullets) {
    if (b.x < left || b.x > right || b.y < top || b.y > bottom) continue;
    ctx.fillStyle = '#FF2E88';
    ctx.beginPath();
    ctx.arc(b.x, b.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,46,136,0.22)';
    ctx.beginPath();
    ctx.arc(b.x, b.y, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const e of s.enemies) {
    const def = ENEMY_BY_ID.get(e.def.id) ?? e.def;
    const pad = def.radius * 3;
    if (e.x < left - pad || e.x > right + pad || e.y < top - pad || e.y > bottom + pad) continue;

    const col = enemyColor(def);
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
      ctx.strokeStyle = col;
      ctx.lineWidth = e.isBoss ? 4 : 2;
      drawPoly(ctx, e.x, e.y, def.radius * scaleK, def.form.symmetry, def.form.jitter, e.uid, def.form.spin, nowMs);
      ctx.stroke();

      if (e.isBoss) {
        ctx.fillStyle = 'rgba(232,196,106,0.10)';
        ctx.fill();
      }

      if (def.form.spikes > 0) {
        for (let i = 0; i < def.form.spikes; i++) {
          const a = (i / def.form.spikes) * Math.PI * 2 + (def.form.spin * nowMs) / 1000;
          ctx.beginPath();
          ctx.moveTo(e.x + Math.cos(a) * def.radius * scaleK, e.y + Math.sin(a) * def.radius * scaleK);
          ctx.lineTo(
            e.x + Math.cos(a) * def.radius * 1.45 * scaleK,
            e.y + Math.sin(a) * def.radius * 1.45 * scaleK
          );
          ctx.stroke();
        }
      }

      if (e.status) {
        ctx.fillStyle = 'rgba(255,120,40,0.25)';
        ctx.fill();
      }
    }

    ctx.globalAlpha = 1;
    if (progress < 1) drawSpawnFx(ctx, fx, e.x, e.y, def.radius * 1.6, progress, col);

    const hpK = Math.max(0, e.hp / e.maxHp);
    const barW = e.isBoss ? 64 : 32;
    const barY = e.y - def.radius - (e.isBoss ? 20 : 13);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(e.x - barW / 2, barY, barW, e.isBoss ? 5 : 4);
    ctx.fillStyle = hpK > 0.5 ? '#39FF88' : '#FF2E88';
    ctx.fillRect(e.x - barW / 2, barY, barW * hpK, e.isBoss ? 5 : 4);
  }

  const hero = heroDefOf(s);
  if (hero) {
    const pal = paletteOf(hero.rig.palette);
    const img = spriteFor(hero.id);

    const pulse = 0.24 + 0.1 * Math.sin(nowMs / 260);
    ctx.strokeStyle = `rgba(57,255,136,${pulse.toFixed(3)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(s.player.x, s.player.y - 8, 26, 0, Math.PI * 2);
    ctx.stroke();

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

  ctx.strokeStyle = 'rgba(57,255,136,0.26)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(s.player.x, s.player.y, s.player.stats.range, 0, Math.PI * 2);
  ctx.stroke();

  if (visual) visual.draw(ctx, cam.scale);

  ctx.restore();
}

export function drawChrome(
  ctx: CanvasRenderingContext2D,
  s: RunState | null,
  w: number,
  h: number
): void {
  drawScanlines(ctx, w, h);
  if (!s) return;
  drawMinimap(ctx, s, w, h, 52);
  drawWaveProgress(ctx, s, w, h, 24);
}

function drawScanlines(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = 'rgba(255,255,255,0.022)';
  for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
}

function drawMinimap(
  ctx: CanvasRenderingContext2D,
  s: RunState,
  w: number,
  h: number,
  insetTop: number
): void {
  const pad = 10;
  const mw = 84;
  const mh = Math.round((mw * s.arena.h) / s.arena.w);
  const mx = w - mw - pad;
  const my = insetTop + pad;

  ctx.save();
  ctx.globalAlpha = 0.72;
  ctx.fillStyle = 'rgba(11,14,20,0.72)';
  ctx.fillRect(mx, my, mw, mh);

  ctx.strokeStyle = 'rgba(42,52,70,0.9)';
  ctx.lineWidth = 1;
  ctx.strokeRect(mx + 0.5, my + 0.5, mw - 1, mh - 1);

  const sx = mw / s.arena.w;
  const sy = mh / s.arena.h;

  for (const e of s.enemies) {
    if (e.isBoss) continue;
    ctx.fillStyle = 'rgba(255,46,136,0.5)';
    ctx.fillRect(mx + e.x * sx - 1, my + e.y * sy - 1, 2, 2);
  }

  for (const e of s.enemies) {
    if (!e.isBoss) continue;
    ctx.fillStyle = '#E8C46A';
    ctx.fillRect(mx + e.x * sx - 2, my + e.y * sy - 2, 4, 4);
  }

  ctx.fillStyle = '#39FF88';
  ctx.fillRect(mx + s.player.x * sx - 2, my + s.player.y * sy - 2, 4, 4);

  ctx.restore();
}

function drawWaveProgress(
  ctx: CanvasRenderingContext2D,
  s: RunState,
  w: number,
  h: number,
  insetBottom: number
): void {
  const mode = MODE_BY_ID.get(s.modeId);
  if (!mode) return;

  const k = Math.max(0, Math.min(1, s.t / Math.max(1, mode.winSec)));
  const pad = 14;
  const barW = w - pad * 2;
  const barH = 3;
  const barY = h - insetBottom - barH - pad;

  ctx.save();
  ctx.fillStyle = 'rgba(42,52,70,0.9)';
  ctx.fillRect(pad, barY, barW, barH);

  const grad = ctx.createLinearGradient(pad, barY, pad + barW, barY);
  grad.addColorStop(0, '#1FBF66');
  grad.addColorStop(1, '#39FF88');
  ctx.fillStyle = grad;
  ctx.fillRect(pad, barY, barW * k, barH);

  ctx.restore();
}
