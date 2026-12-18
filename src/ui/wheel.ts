import { WHEEL } from '../sim/content';
import { loadWheelSkin, slotColor, slotLabel, type WheelSkin } from '../sim/wheelSkin';
import { getRepo } from '../store';
import type { WheelSlot } from '../sim/types';

export interface WheelDeps {
  onClose(): void;
}

interface SpinState {
  spinning: boolean;
  rot: number;
  from: number;
  to: number;
  startedAt: number;
  durMs: number;
  landed: string | null;
  landedLabel: string | null;
  prizeText: string;
}

const TAU = Math.PI * 2;

function easeOutCubic(t: number): number {
  const p = 1 - Math.max(0, Math.min(1, t));
  return 1 - p * p * p;
}

function injectStyle(): void {
  if (document.getElementById('whlS')) return;
  const st = document.createElement('style');
  st.id = 'whlS';
  st.textContent = `
  .whlRoot{display:grid;gap:12px;padding:14px;align-content:start}
  .whlTop{display:flex;gap:8px;flex-wrap:wrap}
  .whlChip{font-size:10px;padding:5px 10px;border-radius:10px;border:1px solid var(--line-soft);
    background:rgba(12,17,25,.8);color:var(--txt-mute)}
  .whlChip b{color:var(--ok)}
  .whlStage{position:relative;display:flex;justify-content:center;padding:6px 0 2px}
  .whlStage canvas{width:min(78vw,320px);height:min(78vw,320px);display:block}
  .whlBtns{display:grid;grid-template-columns:1fr 1fr;gap:8px}
  .whlBtn{min-height:52px;padding:0 14px;border-radius:14px;font-family:inherit;font-size:13px;
    border:1px solid var(--line);background:linear-gradient(180deg,var(--bg-3),var(--bg-2));color:var(--txt)}
  .whlBtn.on{border-color:rgba(70,240,144,.5);background:rgba(70,240,144,.12);color:#EAFBF1}
  .whlBtn[disabled]{opacity:.35}
  .whlRes{min-height:22px;text-align:center;font-size:14px;color:var(--ok);line-height:1.4}
  .whlRes.cold{color:var(--txt-mute);font-size:12px}
  .whlNote{font-size:11px;color:var(--txt-dim);line-height:1.55}
  .whlToast{padding:10px 12px;border-radius:12px;font-size:12px;background:var(--bg-1);
    border:1px solid var(--line)}
  .whlToast.bad{border-color:rgba(255,77,126,.55);color:var(--bad)}
  `;
  document.head.appendChild(st);
}

function spinsLeft(repo: ReturnType<typeof getRepo>): { free: number; ad: number; daily: number } {
  const w = repo.state.wheel;
  const used = Number.isFinite(w.used) ? w.used : 0;
  const adUsed = Number.isFinite(w.adUsed) ? w.adUsed : 0;
  return {
    free: Math.max(0, WHEEL.freeSpins - used),
    ad: Math.max(0, WHEEL.adSpins - adUsed),
    daily: Math.max(0, WHEEL.dailyCap - used),
  };
}

export function mountWheel(host: HTMLElement, deps: WheelDeps): { open(): void; close(): void } {
  injectStyle();

  const repo = getRepo();
  const skin: WheelSkin = loadWheelSkin();
  const slots: WheelSlot[] = WHEEL.slots;

  const spin: SpinState = {
    spinning: false,
    rot: 0,
    from: 0,
    to: 0,
    startedAt: 0,
    durMs: 2600,
    landed: null,
    landedLabel: null,
    prizeText: '',
  };

  let raf = 0;
  let toast: string | null = null;
  let timer = 0;

  function flash(text: string): void {
    toast = text;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      toast = null;
      render();
    }, 2600);
  }

  function angleForIndex(index: number, count: number): number {
    const step = TAU / count;
    return -Math.PI / 2 - (index + 0.5) * step;
  }

  function draw(canvas: HTMLCanvasElement, now: number): void {
    const g = canvas.getContext('2d');
    if (!g) return;

    const w = canvas.clientWidth || 300;
    const h = canvas.clientHeight || 300;
    const cx = w / 2;
    const cy = h / 2;
    const r = Math.min(w, h) * 0.46;
    const count = Math.max(2, slots.length);
    const step = TAU / count;

    g.clearRect(0, 0, w, h);

    let rot = spin.rot;
    if (spin.spinning) {
      const t = (now - spin.startedAt) / spin.durMs;
      if (t >= 1) {
        rot = spin.to;
        spin.rot = rot;
        spin.spinning = false;
        render();
      } else {
        rot = spin.from + (spin.to - spin.from) * easeOutCubic(t);
        spin.rot = rot;
      }
    }

    g.save();
    g.translate(cx, cy);

    g.beginPath();
    g.arc(0, 0, r + 6, 0, TAU);
    g.strokeStyle = 'rgba(30,42,58,.95)';
    g.lineWidth = 2;
    g.stroke();

    g.save();
    g.rotate(rot);

    for (let i = 0; i < count; i++) {
      const slot = slots[i]!;
      const a0 = i * step;
      const a1 = a0 + step;
      const color = slotColor(skin, slot.id, i);

      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, r, a0, a1);
      g.closePath();
      g.globalAlpha = 0.82;
      g.fillStyle = color;
      g.fill();
      g.globalAlpha = 1;

      g.strokeStyle = 'rgba(6,8,13,.75)';
      g.lineWidth = 1.5;
      g.stroke();

      g.save();
      g.rotate(a0 + step / 2);
      g.textAlign = 'right';
      g.textBaseline = 'middle';
      g.fillStyle = 'rgba(6,8,13,.92)';
      g.font = '600 10px ui-monospace, monospace';
      g.fillText(slotLabel(skin, slot.id, slot.label || slot.id).slice(0, 12), r - 12, 0);
      g.restore();
    }

    g.restore();

    g.beginPath();
    g.arc(0, 0, r * 0.2, 0, TAU);
    g.fillStyle = '#0C1119';
    g.fill();
    g.strokeStyle = 'rgba(70,240,144,.6)';
    g.lineWidth = 2;
    g.stroke();

    g.fillStyle = '#46F090';
    g.font = '700 12px ui-monospace, monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('◈', 0, 1);

    g.beginPath();
    g.moveTo(0, -r - 2);
    g.lineTo(-7, -r - 14);
    g.lineTo(7, -r - 14);
    g.closePath();
    g.fillStyle = '#E8EEF6';
    g.fill();

    g.restore();
  }

  function loop(now: number): void {
    const canvas = host.querySelector<HTMLCanvasElement>('#whlCanvas');
    if (canvas) draw(canvas, now);
    raf = requestAnimationFrame(loop);
  }

  function doSpin(kind: 'free' | 'ad'): void {
    if (spin.spinning) return;

    const left = spinsLeft(repo);
    if (kind === 'free' && left.free <= 0) {
      flash('бесплатных вращений нет');
      return;
    }
    if (kind === 'ad' && left.ad <= 0) {
      flash('рекламных вращений нет');
      return;
    }

    let slotId = '';
    let prizeText = '';

    try {
      const res = repo.wheelSpin(kind);
      const rec = res.result as unknown as Record<string, unknown>;
      const rawId = rec['slotId'];
      slotId = typeof rawId === 'string' ? rawId : '';

      const rewardBits = res.rewards
        .filter((r) => r.type === 'bits')
        .reduce((s, r) => s + (r.amount ?? 0), 0);
      const rewardKeys = res.rewards
        .filter((r) => r.type === 'keys')
        .reduce((s, r) => s + (r.amount ?? 0), 0);
      const items = res.rewards.filter((r) => r.type === 'item' || r.type === 'cosmetic').length;
      const vip = res.rewards.some((r) => r.type === 'vip');

      prizeText = [
        rewardBits > 0 ? `+${rewardBits} бит` : '',
        rewardKeys > 0 ? `+${rewardKeys} ключ.` : '',
        items > 0 ? `+${items} предмет` : '',
        vip ? 'допуск' : '',
      ]
        .filter(Boolean)
        .join(' · ');
    } catch (e) {
      flash(e instanceof Error ? e.message : 'вращение не прошло');
      return;
    }

    const idx = Math.max(0, slots.findIndex((s) => s.id === slotId));
    const desired = angleForIndex(idx, slots.length);
    const currentNorm = ((spin.rot % TAU) + TAU) % TAU;
    const desiredNorm = ((desired % TAU) + TAU) % TAU;
    const delta = (((desiredNorm - currentNorm) % TAU) + TAU) % TAU;

    spin.from = spin.rot;
    spin.to = spin.rot + TAU * 5 + delta;
    spin.startedAt = performance.now();
    spin.durMs = 2600;
    spin.spinning = true;
    spin.landed = slotId;

    const slot = slots.find((s) => s.id === slotId);
    spin.landedLabel = slot ? slotLabel(skin, slot.id, slot.label || slot.id) : slotId;
    spin.prizeText = prizeText;
    render();
  }

  function render(): void {
    const left = spinsLeft(repo);
    const st = repo.state.wheel;
    const pity = Number.isFinite(st.pity) ? st.pity : 0;
    const pityLeft = Math.max(0, WHEEL.pityAfter - pity);

    const resText = spin.spinning
      ? 'вращается…'
      : spin.landed === null
        ? 'нажми, чтобы вращать'
        : `${spin.landedLabel ?? ''}${spin.prizeText ? ' · ' + spin.prizeText : ''}`;

    host.innerHTML = `
      <div class="whlRoot">
        <div class="whlTop">
          <span class="whlChip">бесплатно <b>${left.free}</b></span>
          <span class="whlChip">за рекламу <b>${left.ad}</b></span>
          <span class="whlChip">до джекпота <b>${pityLeft}</b></span>
        </div>

        <div class="whlStage"><canvas id="whlCanvas"></canvas></div>

        <div class="whlRes ${spin.landed === null && !spin.spinning ? 'cold' : ''}">${resText}</div>

        <div class="whlBtns">
          <button class="whlBtn on" id="whlFree" ${
            spin.spinning || left.free <= 0 ? 'disabled' : ''
          }>Крутить · бесплатно</button>
          <button class="whlBtn" id="whlAd" ${
            spin.spinning || left.ad <= 0 ? 'disabled' : ''
          }>Крутить · реклама</button>
        </div>

        <div class="whlNote">шансы открыты: приз выбирается по весу, джекпот гарантирован на ${WHEEL.pityAfter}-м вращении. реклама даёт спины, но не силу.</div>
        <div class="whlNote">${slots
          .map((s, i) => slotLabel(skin, s.id, s.label || s.id))
          .slice(0, 5)
          .join(' · ')}</div>

        ${toast ? `<div class="whlToast bad">${toast}</div>` : ''}
      </div>`;

    const canvas = host.querySelector<HTMLCanvasElement>('#whlCanvas');
    if (canvas) {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.floor(canvas.clientWidth * dpr);
      canvas.height = Math.floor(canvas.clientHeight * dpr);
      const g = canvas.getContext('2d');
      if (g) g.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    host.querySelector<HTMLButtonElement>('#whlFree')?.addEventListener('click', () => doSpin('free'));
    host.querySelector<HTMLButtonElement>('#whlAd')?.addEventListener('click', () => doSpin('ad'));
    void deps;
  }

  return {
    open(): void {
      host.hidden = false;
      spin.landed = null;
      spin.landedLabel = null;
      spin.prizeText = '';
      spin.spinning = false;
      spin.rot = 0;
      render();
      window.cancelAnimationFrame(raf);
      raf = requestAnimationFrame(loop);
    },
    close(): void {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      host.hidden = true;
      host.innerHTML = '';
    },
  };
}
