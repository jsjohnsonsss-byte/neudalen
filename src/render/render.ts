import type { RunState } from '../sim/run';
import { ENEMY_BY_ID, HEROES, FX, PALETTES, MODE_BY_ID } from '../sim/content';
import { reskinColor } from '../sim/seasonRuntime';
import { weaponForHero, weaponRange, weaponGlyph } from '../sim/weapons';
import { effectFor } from '../sim/weaponEffects';
import { drawRig } from './rig';
import { drawSpawnFx } from './fx';
import { drawStrikes } from './weaponFx';
import { spriteFor } from './sprites';
import { drawCalibrated } from './spriteCalib';
import type { VisualState } from './visual';
import type { EnemyDef, HeroDef, PaletteDef } from '../sim/types';

const FALLBACK_PAL: PaletteDef = { id: 'ash', main: '#8494A9', accent: '#E8EEF6', dark: '#121A26' };

const MIN_ZOOM = 1.1;
const MAX_ZOOM = 2.6;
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
  ctx.fillStyle = '#06080D';
  ctx.fillRect(0, 0, w, h);

  const grad = ctx.createRadialGradient(
    w / 2,
    h / 2,
    Math.min(w, h) * 0.15,
    w / 2,
    h / 2,
    Math.max(w, h) * 0.9
  );
  grad.addColorStop(0, 'rgba(70,240,144,0.035)');
  grad.addColorStop(0.6, 'rgba(70,240,144,0.012)');
  grad.addColorStop(1, 'rgba(6,8,13,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
}

function drawMarkRing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  leftMs: number,
  nowMs: number
): void {
  const k = Math.min(1, leftMs / 2600);
  ctx.save();
  ctx.globalAlpha = 0.55 * k;
  ctx.strokeStyle = '#6C8CFF';
  ctx.lineWidth = 1.6;
  const rr = radius * (1.5 + 0.25 * Math.sin(nowMs / 140));
  ctx.beginPath();
  ctx.arc(x, y, rr, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 0.35 * k;
  ctx.beginPath();
  ctx.arc(x, y, rr + 3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawBleedDrops(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  nowMs: number
): void {
  ctx.save();
  ctx.globalAlpha = 0.7;
  ctx.fillStyle = '#FF7A3D';
  for (let i = 0; i < 3; i++) {
    const t = (nowMs / 420 + i * 0.33) % 1;
    const px = x + (i - 1) * 6;
    const py = y + radius * 0.5 + t * 14;
    ctx.beginPath();
    ctx.arc(px, py, 1.8 * (1 - t), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawRampRing(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  stacks: number,
  step: number
): void {
  const k = Math.min(1.2, stacks * step);
  if (k < 0.02) return;
  ctx.save();
  ctx.globalAlpha = 0.35 + 0.2 * k;
  ctx.strokeStyle = '#6C8CFF';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y - 8, 28 + k * 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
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

  ctx.strokeStyle = 'rgba(70,240,144,0.05)';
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

  const pulse = 0.32 + 0.08 * Math.sin(s.t * 2.4);
  ctx.strokeStyle = `rgba(255,77,126,${pulse.toFixed(3)})`;
  ctx.lineWidth = 3 / cam.scale;
  ctx.strokeRect(0, 0, s.arena.w, s.arena.h);

  for (const p of s.pickups) {
    if (p.x < left || p.x > right || p.y < top || p.y > bottom) continue;
    ctx.fillStyle = 'rgba(70,240,144,0.85)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(70,240,144,0.18)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const b of s.bullets) {
    if (b.x < left || b.x > right || b.y < top || b.y > bottom) continue;
    ctx.fillStyle = '#FF4D7E';
    ctx.beginPath();
    ctx.arc(b.x, b.y, 4.5, 0, Math.PI * 2);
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
    const alpha = Math.max(0.15, progress);

    const img = spriteFor(def.id);
    if (img) {
      const size = def.radius * 4;
      drawCalibrated(ctx, img, def.id, e.x, e.y, size, alpha);
    } else {
      const scaleK = 0.55 + 0.45 * progress;
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = col;
      ctx.lineWidth = e.isBoss ? 4 : 2;
      drawPoly(ctx, e.x, e.y, def.radius * scaleK, def.form.symmetry, def.form.jitter, e.uid, def.form.spin, nowMs);
      ctx.stroke();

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
        ctx.fillStyle = 'rgba(255,120,40,0.28)';
        ctx.fill();
      }
      if (e.markedMs > 0) {
        ctx.fillStyle = 'rgba(108,140,255,0.22)';
        ctx.fill();
      }
    }

    ctx.globalAlpha = 1;
    if (progress < 1) drawSpawnFx(ctx, fx, e.x, e.y, def.radius * 1.6, progress, col);

    if (e.markedMs > 0) drawMarkRing(ctx, e.x, e.y, def.radius, e.markedMs, nowMs);
    if (e.status && e.status.burnMs > 0) drawBleedDrops(ctx, e.x, e.y, def.radius, nowMs);

    const hpK = Math.max(0, e.hp / e.maxHp);
    const barW = e.isBoss ? 64 : 32;
    const barY = e.y - def.radius - (e.isBoss ? 20 : 13);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(e.x - barW / 2, barY, barW, e.isBoss ? 5 : 4);
    ctx.fillStyle = hpK > 0.5 ? '#46F090' : '#FF4D7E';
    ctx.fillRect(e.x - barW / 2, barY, barW * hpK, e.isBoss ? 5 : 4);
  }

  const hero = heroDefOf(s);
  const wdef = weaponForHero(hero);
  const reach = weaponRange(s.player.stats.range, wdef);
  const eff = effectFor(wdef);

  const glow = 0.18 + 0.08 * Math.sin(nowMs / 260);
  ctx.strokeStyle = `rgba(70,240,144,${glow.toFixed(3)})`;
  ctx.lineWidth = 1 / cam.scale;
  ctx.beginPath();
  ctx.arc(s.player.x, s.player.y, reach, 0, Math.PI * 2);
  ctx.stroke();

  if (s.ramp > 0.5) drawRampRing(ctx, s.player.x, s.player.y, s.ramp, eff.value);

  if (hero) {
    const pal = paletteOf(hero.rig.palette);
    const img = spriteFor(hero.id);

    ctx.strokeStyle = `rgba(70,240,144,${(glow * 1.4).toFixed(3)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(s.player.x, s.player.y - 8, 26, 0, Math.PI * 2);
    ctx.stroke();

    if (img) {
      drawCalibrated(ctx, img, hero.id, s.player.x, s.player.y, 72, 1);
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
    ctx.strokeStyle = '#E8EEF6';
    ctx.lineWidth = 2;
    drawPoly(ctx, s.player.x, s.player.y, 18, 6, 8, 7, 0.5, nowMs);
    ctx.stroke();
  }

  drawStrikes(ctx, s.strikes, nowMs);

  ctx.globalAlpha = 0.9;
  ctx.fillStyle = '#46F090';
  ctx.font = '10px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(weaponGlyph(wdef), s.player.x + 18, s.player.y - 24);
  ctx.textAlign = 'start';
  ctx.globalAlpha = 1;

  if (visual) visual.draw(ctx, cam.scale);

  ctx.restore();
}

export function drawChrome(
  ctx: CanvasRenderingContext2D,
  s: RunState | null,
  w: number,
  h: number
): void {
  ctx.fillStyle = 'rgba(255,255,255,0.02)';
  for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
  if (!s) return;

  const pad = 10;
  const mw = 84;
  const mh = Math.round((mw * s.arena.h) / s.arena.w);
  const mx = w - mw - pad;
  const my = 112 + pad;

  ctx.save();
  ctx.globalAlpha = 0.7;
  ctx.fillStyle = 'rgba(6,8,13,0.72)';
  ctx.fillRect(mx, my, mw, mh);
  ctx.strokeStyle = 'rgba(30,42,58,0.9)';
  ctx.lineWidth = 1;
  ctx.strokeRect(mx + 0.5, my + 0.5, mw - 1, mh - 1);

  const sx = mw / s.arena.w;
  const sy = mh / s.arena.h;
  for (const e of s.enemies) {
    if (e.isBoss) continue;
    ctx.fillStyle = e.markedMs > 0 ? 'rgba(108,140,255,0.7)' : 'rgba(255,77,126,0.5)';
    ctx.fillRect(mx + e.x * sx - 1, my + e.y * sy - 1, 2, 2);
  }
  ctx.fillStyle = '#46F090';
  ctx.fillRect(mx + s.player.x * sx - 2, my + s.player.y * sy - 2, 4, 4);
  ctx.restore();

  const mode = MODE_BY_ID.get(s.modeId);
  if (mode) {
    const k = Math.max(0, Math.min(1, s.t / Math.max(1, mode.winSec)));
    const barW = w - 28;
    const barY = h - 27;
    ctx.fillStyle = 'rgba(30,42,58,0.9)';
    ctx.fillRect(14, barY, barW, 3);
    const g = ctx.createLinearGradient(14, barY, 14 + barW, barY);
    g.addColorStop(0, '#25B96E');
    g.addColorStop(1, '#46F090');
    ctx.fillStyle = g;
    ctx.fillRect(14, barY, barW * k, 3);
  }
}
