import {
  createRun,
  stepRun,
  pickCard,
  rerollOffers,
  runResult,
  type Input,
  type RunState,
} from '../sim/run';
import { draw } from '../render/render';
import { MODES, validateContent } from '../sim/content';

interface Joy {
  id: number;
  ox: number;
  oy: number;
  x: number;
  y: number;
  active: boolean;
}

type OverlayKind = 'hub' | 'draft' | 'result' | 'pause' | 'none';

export function mountApp(root: HTMLElement): void {
  const errors = validateContent();

  root.innerHTML = `
    <div class="wrap">
      <canvas id="game"></canvas>
      <div class="hud" id="hud"></div>
      <button class="pause" id="pause">II</button>
      <div class="overlay" id="overlay"></div>
    </div>`;

  const canvas = root.querySelector<HTMLCanvasElement>('#game');
  const hud = root.querySelector<HTMLElement>('#hud');
  const overlay = root.querySelector<HTMLElement>('#overlay');
  const pauseBtn = root.querySelector<HTMLButtonElement>('#pause');
  if (!canvas || !hud || !overlay || !pauseBtn) return;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  let state: RunState | null = null;
  let paused = false;
  let overlayKind: OverlayKind = 'none';
  let screenEnteredAt = performance.now();
  let joy: Joy = { id: -1, ox: 0, oy: 0, x: 0, y: 0, active: false };

  function resize(): void {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas!.width = Math.floor(canvas!.clientWidth * dpr);
    canvas!.height = Math.floor(canvas!.clientHeight * dpr);
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  function setOverlay(kind: OverlayKind, html = ''): void {
    overlayKind = kind;
    screenEnteredAt = performance.now();
    if (kind === 'none') {
      overlay!.classList.add('hidden');
      overlay!.innerHTML = '';
      return;
    }
    overlay!.classList.remove('hidden');
    overlay!.innerHTML = html;
  }

  function guardOk(): boolean {
    return performance.now() - screenEnteredAt >= 150;
  }

  function showHub(): void {
    const list = MODES.map(
      (m) => `<button class="btn" data-mode="${m.id}">${m.name}</button>`
    ).join('');
    setOverlay(
      'hub',
      `<div class="title">ВРЕДИНА</div>
       <div class="sub">Канал открыт. Выбери срез.</div>
       <div class="row" id="modes">${list}</div>
       <div class="sub">${errors.length ? 'Опись контента: ' + errors.length + ' замечаний' : 'Опись контента цела'}</div>`
    );
    overlay!.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!guardOk()) return;
        const modeId = btn.dataset.mode ?? 'flow';
        state = createRun(Math.floor(Math.random() * 1e9), modeId);
        paused = false;
        setOverlay('none');
      });
    });
  }

  function showPause(): void {
    setOverlay(
      'pause',
      `<div class="title">Процесс остановлен</div>
       <button class="btn" id="resume">Вернуться</button>
       <button class="btn ghost" id="leave">Покинуть срез</button>`
    );
    overlay!.querySelector<HTMLButtonElement>('#resume')?.addEventListener('click', () => {
      if (!guardOk()) return;
      paused = false;
      setOverlay('none');
    });
    overlay!.querySelector<HTMLButtonElement>('#leave')?.addEventListener('click', () => {
      if (!guardOk()) return;
      state = null;
      paused = false;
      showHub();
    });
  }

  function showDraft(s: RunState): void {
    if (!s.offers) return;
    const cards = s.offers
      .map(
        (c, i) =>
          `<button class="card ${c.rarity}" data-i="${i}">
             <div class="n">${c.name}</div>
             <div class="d">${c.desc}</div>
           </button>`
      )
      .join('');
    setOverlay(
      'draft',
      `<div class="title">Выбор записи</div>
       <div class="sub">Уровень ${s.level} · свободно ${s.rerollsLeft} реролла</div>
       <div class="cards">${cards}</div>
       <button class="btn ghost" id="reroll">Сменить предложение</button>`
    );
    overlay!.querySelectorAll<HTMLButtonElement>('[data-i]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!guardOk()) return;
        const i = Number(btn.dataset.i ?? '0');
        pickCard(s, i);
        setOverlay('none');
      });
    });
    overlay!.querySelector<HTMLButtonElement>('#reroll')?.addEventListener('click', () => {
      if (!guardOk()) return;
      rerollOffers(s);
      showDraft(s);
    });
  }

  function showResult(s: RunState): void {
    const r = runResult(s);
    const win = r.status === 'won';
    setOverlay(
      'result',
      `<div class="title">${win ? 'Запись внесена в опись' : 'Сессия прервана'}</div>
       <div class="stat">${r.score}</div>
       <div class="sub">Биты: ${r.bits} · Убито: ${r.kills} · Уровень: ${r.level}<br>
       ${win ? 'Вынесено из среза.' : 'Невынесенное утрачено.'}${r.mutator ? '<br>Мутатор: ' + r.mutator : ''}</div>
       <div class="row">
         <button class="btn" id="again">Ещё срез</button>
         <button class="btn ghost" id="hub">В хаб</button>
       </div>`
    );
    overlay!.querySelector<HTMLButtonElement>('#again')?.addEventListener('click', () => {
      if (!guardOk()) return;
      const mode = s.modeId;
      state = createRun(Math.floor(Math.random() * 1e9), mode, { lastRun: s.taken });
      setOverlay('none');
    });
    overlay!.querySelector<HTMLButtonElement>('#hub')?.addEventListener('click', () => {
      if (!guardOk()) return;
      state = null;
      showHub();
    });
  }

  pauseBtn.addEventListener('click', () => {
    if (!state || state.status !== 'running' || state.offers) return;
    paused = true;
    showPause();
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (!state || paused || state.status !== 'running' || state.offers) return;
    if (joy.active) return;
    joy = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0, active: true };
    try { canvas.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!joy.active || e.pointerId !== joy.id) return;
    const dx = e.clientX - joy.ox;
    const dy = e.clientY - joy.oy;
    const len = Math.hypot(dx, dy);
    const max = 64;
    const k = len > max ? max / len : 1;
    joy.x = (dx * k) / max;
    joy.y = (dy * k) / max;
  });

  const endJoy = (e: PointerEvent): void => {
    if (e.pointerId === joy.id) joy = { id: -1, ox: 0, oy: 0, x: 0, y: 0, active: false };
  };
  canvas.addEventListener('pointerup', endJoy);
  canvas.addEventListener('pointercancel', endJoy);
  canvas.addEventListener('pointerleave', endJoy);

  let last = performance.now();
  function frame(now: number): void {
    const dt = Math.min(33, now - last);
    last = now;

    if (state && !paused && state.status === 'running' && !state.offers) {
      const input: Input = { mx: joy.x, my: joy.y };
      stepRun(state, input, dt);
    }

    draw(ctx!, state, canvas!.clientWidth, canvas!.clientHeight, now);

    if (state) {
      hud!.innerHTML = `<span>Слой ${state.level}</span><span>Биты ${state.bits}</span><span>${Math.max(0, Math.round(state.player.hp))}</span>`;
      if (state.offers && overlayKind !== 'draft') showDraft(state);
      if (state.status !== 'running' && overlayKind !== 'result') showResult(state);
    } else {
      hud!.innerHTML = '';
    }

    requestAnimationFrame(frame);
  }

  showHub();
  requestAnimationFrame(frame);
}
