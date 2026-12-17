import {
  pArr, pNum, pStr,
  type CosmeticDef, type Equipped,
} from '../sim/cosmetics';

interface Burst {
  x: number;
  y: number;
  colors: string[];
  count: number;
  aggro: number;
  life: number;
  maxLife: number;
  ring: boolean;
}

export class CosmeticFx {
  private bursts: Burst[] = [];

  pushKill(x: number, y: number, def: CosmeticDef | null): void {
    if (!def || def.renderer !== 'burst') return;
    this.bursts.push({
      x,
      y,
      colors: pArr(def, 'colors', ['#39FF88']),
      count: Math.max(4, Math.round(pNum(def, 'count', 10))),
      aggro: 90 + Math.random() * 70,
      life: 0,
      maxLife: 520,
      ring: pNum(def, 'ring', 0) > 0,
    });
    if (this.bursts.length > 40) this.bursts.splice(0, this.bursts.length - 40);
  }

  clear(): void {
    this.bursts = [];
  }

  update(dtMs: number): void {
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i]!;
      b.life += dtMs;
      if (b.life >= b.maxLife) this.bursts.splice(i, 1);
    }
  }

  draw(ctx: CanvasRenderingContext2D, scale: number): void {
    const inv = 1 / Math.max(0.1, scale);
    for (const b of this.bursts) {
      const k = 1 - b.life / b.maxLife;
      const p = b.life / b.maxLife;

      for (let i = 0; i < b.count; i++) {
        const a = (i / b.count) * Math.PI * 2 + p * 1.2;
        const d = b.aggro * p;
        const px = b.x + Math.cos(a) * d;
        const py = b.y + Math.sin(a) * d;
        ctx.globalAlpha = Math.max(0, k);
        ctx.fillStyle = b.colors[i % b.colors.length]!;
        ctx.beginPath();
        ctx.arc(px, py, 2.2 * inv, 0, Math.PI * 2);
        ctx.fill();
      }

      if (b.ring) {
        ctx.globalAlpha = Math.max(0, k * 0.7);
        ctx.strokeStyle = b.colors[0]!;
        ctx.lineWidth = 1.6 * inv;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.aggro * 0.9 * p, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }
}

export function drawAura(
  ctx: CanvasRenderingContext2D,
  def: CosmeticDef | null,
  x: number,
  y: number,
  tMs: number,
  scale: number
): void {
  if (!def) return;
  const inv = 1 / Math.max(0.1, scale);

  if (def.renderer === 'orbit') {
    const count = Math.max(1, Math.round(pNum(def, 'count', 2)));
    const radius = Math.max(12, pNum(def, 'radius', 30));
    const size = Math.max(1.5, pNum(def, 'size', 2.4));
    const color = pStr(def, 'color', '#39FF88');
    const speed = Math.max(0.1, pNum(def, 'speed', 0.7));
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (tMs / 1000) * speed;
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * radius, y - 6 + Math.sin(a) * radius * 0.42, size * inv, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    return;
  }

  if (def.renderer === 'pulse') {
    const color = pStr(def, 'color', '#FF9F3D');
    const rings = Math.max(1, Math.round(pNum(def, 'rings', 2)));
    const speed = Math.max(0.2, pNum(def, 'speed', 1.4));
    for (let i = 0; i < rings; i++) {
      const phase = ((tMs / 1000) * speed + i / rings) % 1;
      ctx.globalAlpha = Math.max(0, 0.55 * (1 - phase));
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6 * inv;
      ctx.beginPath();
      ctx.arc(x, y - 6, 16 + phase * 34, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    return;
  }

  if (def.renderer === 'embers') {
    const color = pStr(def, 'color', '#FF2E88');
    const count = Math.max(3, Math.round(pNum(def, 'count', 12)));
    const rise = Math.max(10, pNum(def, 'rise', 32));
    for (let i = 0; i < count; i++) {
      const seed = (i * 97) % 100 / 100;
      const phase = ((tMs / 1000) * (0.4 + seed * 0.5) + seed) % 1;
      const px = x + Math.sin(seed * 40 + phase * 6) * 16;
      const py = y - phase * rise;
      ctx.globalAlpha = Math.max(0, 0.85 * (1 - phase));
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(px, py, 1.8 * inv, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    return;
  }

  if (def.renderer === 'halo') {
    const color = pStr(def, 'color', '#4C7DFF');
    const radius = Math.max(14, pNum(def, 'radius', 26));
    ctx.globalAlpha = 0.75;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2 * inv;
    ctx.beginPath();
    ctx.arc(x, y - radius * 1.2, radius * 0.7, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

export function drawTrail(
  ctx: CanvasRenderingContext2D,
  def: CosmeticDef | null,
  x: number,
  y: number,
  vx: number,
  vy: number,
  tMs: number,
  scale: number
): void {
  if (!def) return;
  const len = Math.hypot(vx, vy);
  if (len < 0.2) return;

  const inv = 1 / Math.max(0.1, scale);
  const ux = -vx / len;
  const uy = -vy / len;

  if (def.renderer === 'ribbon') {
    const color = pStr(def, 'color', '#FF9F3D');
    const alt = pStr(def, 'alt', color);
    const width = Math.max(3, pNum(def, 'width', 9));
    const life = Math.max(3, Math.round(pNum(def, 'life', 6)));
    for (let i = 1; i <= life; i++) {
      const k = 1 - i / (life + 1);
      ctx.globalAlpha = 0.45 * k;
      ctx.fillStyle = i % 2 === 0 ? color : alt;
      ctx.beginPath();
      ctx.arc(x + ux * i * 7, y + uy * i * 7 - 6, (width * k) / 2 * inv, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    return;
  }

  if (def.renderer === 'sparkTrail') {
    const color = pStr(def, 'color', '#3FD1C1');
    const count = Math.max(3, Math.round(pNum(def, 'count', 8)));
    for (let i = 0; i < count; i++) {
      const k = 1 - i / count;
      const jitter = Math.sin(tMs / 120 + i * 2.1) * 5;
      ctx.globalAlpha = 0.7 * k;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(
        x + ux * i * 6 + uy * jitter,
        y + uy * i * 6 + ux * jitter - 6,
        1.9 * inv,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

export function drawPet(
  ctx: CanvasRenderingContext2D,
  def: CosmeticDef | null,
  x: number,
  y: number,
  tMs: number,
  scale: number
): void {
  if (!def || def.renderer !== 'drone') return;
  const inv = 1 / Math.max(0.1, scale);
  const color = pStr(def, 'color', '#39FF88');
  const radius = Math.max(18, pNum(def, 'radius', 44));
  const size = Math.max(2, pNum(def, 'size', 4));
  const a = (tMs / 1000) * 1.1;
  const px = x + Math.cos(a) * radius;
  const py = y - 16 + Math.sin(a) * radius * 0.5;

  ctx.globalAlpha = 0.9;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(px, py, size * inv, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 0.35;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1 * inv;
  ctx.beginPath();
  ctx.arc(px, py, size * 2.2 * inv, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

export function drawNameplate(
  ctx: CanvasRenderingContext2D,
  def: CosmeticDef | null,
  x: number,
  y: number,
  text: string,
  tMs: number,
  scale: number
): void {
  if (!def || def.renderer !== 'plate' || !text) return;
  const inv = 1 / Math.max(0.1, scale);
  const color = pStr(def, 'color', '#9AA7B8');
  const glow = pNum(def, 'glow', 0);

  ctx.globalAlpha = 0.9;
  ctx.font = `600 ${Math.max(8, Math.round(10 * inv))}px ui-monospace, monospace`;
  ctx.textAlign = 'center';

  const w = ctx.measureText(text).width + 14;
  const py = y - 28;

  if (glow > 0) {
    ctx.globalAlpha = 0.22 + 0.1 * Math.sin(tMs / 400);
    ctx.fillStyle = color;
    ctx.fillRect(x - w / 2 - 2, py - 11, w + 4, 18);
  }

  ctx.globalAlpha = 0.95;
  ctx.fillStyle = color;
  ctx.fillText(text, x, py);

  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1 * inv;
  ctx.strokeRect(x - w / 2, py - 12, w, 16);

  if (glow > 1) {
    ctx.globalAlpha = 0.4;
    ctx.strokeRect(x - w / 2 - 3, py - 15, w + 6, 22);
  }

  ctx.globalAlpha = 1;
  ctx.textAlign = 'start';
}

export function drawSpawnFx(
  ctx: CanvasRenderingContext2D,
  def: CosmeticDef | null,
  x: number,
  y: number,
  progress: number,
  scale: number
): void {
  if (!def || def.renderer !== 'rift') return;
  const inv = 1 / Math.max(0.1, scale);
  const color = pStr(def, 'color', '#9AA7B8');
  const rings = Math.max(1, Math.round(pNum(def, 'rings', 2)));
  const p = Math.max(0, Math.min(1, progress));

  for (let i = 0; i < rings; i++) {
    const k = Math.max(0, p - i * 0.1);
    ctx.globalAlpha = Math.max(0, 0.8 * (1 - p));
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.8 * inv;
    ctx.beginPath();
    ctx.arc(x, y - 6, 10 + k * 34, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

export function drawFilter(
  ctx: CanvasRenderingContext2D,
  def: CosmeticDef | null,
  w: number,
  h: number,
  tMs: number
): void {
  if (!def || def.renderer !== 'screenFilter') return;
  const type = pStr(def, 'type', 'scan');
  const intensity = Math.max(0.1, Math.min(1, pNum(def, 'intensity', 0.6)));

  if (type === 'scan') {
    ctx.globalAlpha = 0.06 * intensity;
    ctx.fillStyle = '#39FF88';
    const off = Math.floor((tMs / 40) % 4);
    for (let y = off; y < h; y += 4) ctx.fillRect(0, y, w, 1);
    ctx.globalAlpha = 1;
    return;
  }

  if (type === 'vignette') {
    const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.32, w / 2, h / 2, Math.max(w, h) * 0.78);
    grad.addColorStop(0, 'rgba(11,14,20,0)');
    grad.addColorStop(1, `rgba(11,14,20,${(0.72 * intensity).toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    return;
  }

  if (type === 'chroma') {
    ctx.globalAlpha = 0.05 * intensity;
    ctx.fillStyle = '#FF2E88';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#3FD1C1';
    ctx.fillRect(2, 1, w - 4, h - 2);
    ctx.globalAlpha = 1;
  }
}

export function drawPose(
  ctx: CanvasRenderingContext2D,
  def: CosmeticDef | null,
  x: number,
  y: number,
  tMs: number
): void {
  if (!def || def.renderer !== 'pose') return;
  const color = pStr(def, 'color', '#39FF88');
  const count = Math.max(4, Math.round(pNum(def, 'count', 10)));

  for (let i = 0; i < count; i++) {
    const seed = (i * 53) % 100 / 100;
    const phase = ((tMs / 1000) * (0.25 + seed * 0.4) + seed) % 1;
    const px = x + Math.sin(seed * 30 + tMs / 900) * 46;
    const py = y - phase * 90;
    ctx.globalAlpha = Math.max(0, 0.7 * (1 - phase));
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(px, py, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function drawEquippedWorld(
  ctx: CanvasRenderingContext2D,
  eq: Equipped,
  defs: {
    aura: CosmeticDef | null;
    trail: CosmeticDef | null;
    pet: CosmeticDef | null;
    nameplate: CosmeticDef | null;
  },
  x: number,
  y: number,
  vx: number,
  vy: number,
  nick: string,
  tMs: number,
  scale: number
): void {
  drawTrail(ctx, defs.trail, x, y, vx, vy, tMs, scale);
  drawAura(ctx, defs.aura, x, y, tMs, scale);
  drawPet(ctx, defs.pet, x, y, tMs, scale);
  drawNameplate(ctx, defs.nameplate, x, y, nick, tMs, scale);
  void eq;
}
