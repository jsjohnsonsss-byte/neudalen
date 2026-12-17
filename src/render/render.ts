import type { RunState } from '../sim/run';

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

export interface ViewTransform {
  scale: number;
  ox: number;
  oy: number;
}

export function computeView(w: number, h: number, arenaW: number, arenaH: number): ViewTransform {
  const scale = Math.min(w / arenaW, h / arenaH);
  return { scale, ox: (w - arenaW * scale) / 2, oy: (h - arenaH * scale) / 2 };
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
    ctx.fillStyle = 'rgba(57,255,136,0.10)';
    for (let i = 0; i < 40; i++) {
      const y = (i / 40) * h;
      ctx.fillRect(0, y, w, 1);
    }
    return;
  }

  const v = computeView(w, h, s.arena.w, s.arena.h);
  ctx.save();
  ctx.translate(v.ox, v.oy);
  ctx.scale(v.scale, v.scale);

  ctx.strokeStyle = 'rgba(57,255,136,0.06)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx <= s.arena.w; gx += 80) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, s.arena.h);
    ctx.stroke();
  }
  for (let gy = 0; gy <= s.arena.h; gy += 80) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(s.arena.w, gy);
    ctx.stroke();
  }

  for (const p of s.pickups) {
    ctx.fillStyle = '#39FF88';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const e of s.enemies) {
    const age = s.t * 1000 - e.bornMs;
    const spawnK = Math.min(1, age / 160);
    const r = e.def.radius * (0.6 + 0.4 * spawnK);
    ctx.globalAlpha = 0.25 + 0.75 * spawnK;
    ctx.strokeStyle = e.def.color;
    ctx.lineWidth = 2;
    drawPoly(ctx, e.x, e.y, r, e.def.form.symmetry, e.def.form.jitter, e.uid, e.def.form.spin, nowMs);
    ctx.stroke();
    if (e.status) {
      ctx.fillStyle = 'rgba(255,120,40,0.25)';
      ctx.fill();
    }
    const hpK = Math.max(0, e.hp / e.maxHp);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(e.x - 16, e.y - r - 10, 32, 4);
    ctx.fillStyle = hpK > 0.5 ? '#39FF88' : '#FF2E88';
    ctx.fillRect(e.x - 16, e.y - r - 10, 32 * hpK, 4);
  }

  ctx.globalAlpha = 1;
  ctx.strokeStyle = '#E6EDF3';
  ctx.lineWidth = 2;
  drawPoly(ctx, s.player.x, s.player.y, 18, 6, 8, 7, 0.5, nowMs);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(57,255,136,0.5)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(s.player.x, s.player.y, s.player.stats.range, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#39FF88';
  ctx.beginPath();
  ctx.arc(s.player.x, s.player.y, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}
