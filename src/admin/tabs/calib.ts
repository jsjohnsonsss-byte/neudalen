import { ENEMIES, HEROES } from '../../sim/content';
import { loadSprites } from '../../sim/spriteStore';
import {
  CALIB_DEFAULT, calibOf, drawCalibrated, loadCalibMap, resetCalib, setCalib,
  type SpriteCalib,
} from '../../render/spriteCalib';
import { el, note, rangeInput, row } from '../fields';

export interface CalibDeps {
  rerender(): void;
}

function injectStyle(): void {
  if (document.getElementById('admCalibS')) return;
  const st = document.createElement('style');
  st.id = 'admCalibS';
  st.textContent = `
  .calFrame{position:relative;width:180px;height:180px;margin:8px auto;
    border:1px solid var(--line);border-radius:14px;overflow:hidden;background:#070A10}
  .calFrame canvas{display:block;width:180px;height:180px}
  .calGrid{position:absolute;inset:0;pointer-events:none;
    background-image:
      linear-gradient(to right, rgba(70,240,144,.14) 1px, transparent 1px),
      linear-gradient(to bottom, rgba(70,240,144,.14) 1px, transparent 1px);
    background-size:18px 18px}
  .calBase{position:absolute;left:0;right:0;bottom:26px;height:1px;background:rgba(255,198,92,.5)}
  .calPivot{position:absolute;left:50%;bottom:26px;width:7px;height:7px;margin:0 0 -3px -3px;
    border-radius:4px;background:var(--warn)}
  .calHint{font-size:10px;color:var(--txt-mute);text-align:center;line-height:1.5;margin-top:2px}
  `;
  document.head.appendChild(st);
}

function nameOf(id: string): string {
  const e = ENEMIES.find((x) => x.id === id);
  if (e) return e.name;
  const h = HEROES.find((x) => x.id === id);
  if (h) return h.name;
  return id;
}

export function tabCalib(deps: CalibDeps): HTMLElement {
  injectStyle();

  const wrap = el('div');
  const sprites = loadSprites();
  const ids = Object.keys(sprites).sort();
  const map = loadCalibMap();

  wrap.appendChild(
    note(
      'поправка ставит картинку точно на точку опоры: сдвиг, масштаб и поворот. жёлтая линия — пол, точка — середина подошвы.'
    )
  );

  if (ids.length === 0) {
    wrap.appendChild(note('спрайтов пока нет. загрузи их во вкладке «Спрайты» — тогда появится калибровка.'));
    return wrap;
  }

  const chosen = ids[0] ?? '';
  const counter = el('div', 'admSect', `загружено ${ids.length} · с поправкой ${Object.keys(map).length}`);
  wrap.appendChild(counter);

  for (const id of ids) {
    const cur: SpriteCalib = calibOf(id);
    const card = el('div', 'admCheck');

    const head = el('div', 'admBar');
    head.style.position = 'static';
    head.style.padding = '0 0 6px';
    head.appendChild(el('div', 'grow', `${nameOf(id)} · ${id}`));
    card.appendChild(head);

    const frame = el('div', 'calFrame');
    const canvas = el('canvas');
    canvas.width = 180;
    canvas.height = 180;
    frame.appendChild(canvas);
    const grid = el('div', 'calGrid');
    frame.appendChild(grid);
    const base = el('div', 'calBase');
    frame.appendChild(base);
    const pivot = el('div', 'calPivot');
    frame.appendChild(pivot);
    card.appendChild(frame);
    card.appendChild(el('div', 'calHint', 'двигай ползунки — картинка встанет по линии'));

    const paint = (): void => {
      const g = canvas.getContext('2d');
      if (!g) return;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, 180, 180);
      g.fillStyle = '#070A10';
      g.fillRect(0, 0, 180, 180);

      const url = sprites[id];
      if (!url) return;
      const G = globalThis as unknown as { Image?: new () => HTMLImageElement };
      if (!G.Image) return;

      const img = new G.Image();
      img.onload = () => {
        g.clearRect(0, 0, 180, 180);
        g.fillStyle = '#070A10';
        g.fillRect(0, 0, 180, 180);
        drawCalibrated(g, img, id, 90, 154, 120, 1);
      };
      img.src = url;
    };
    paint();

    const patch = (p: Partial<SpriteCalib>): void => {
      const next = { ...cur, ...p };
      cur.dx = next.dx;
      cur.dy = next.dy;
      cur.scale = next.scale;
      cur.rot = next.rot;
      setCalib(id, cur);
      paint();
    };

    card.appendChild(row('Сдвиг X', rangeInput(cur.dx, -0.5, 0.5, 0.01, (v) => patch({ dx: v }))));
    card.appendChild(row('Сдвиг Y', rangeInput(cur.dy, -0.5, 0.5, 0.01, (v) => patch({ dy: v }))));
    card.appendChild(row('Масштаб', rangeInput(cur.scale, 0.4, 2.4, 0.01, (v) => patch({ scale: v }))));
    card.appendChild(row('Поворот', rangeInput(cur.rot, -180, 180, 1, (v) => patch({ rot: v }))));

    const btns = el('div', 'admBar');
    btns.style.position = 'static';

    const zero = el('button', 'admBtn', 'Сбросить этот');
    zero.addEventListener('click', () => {
      resetCalib(id);
      cur.dx = CALIB_DEFAULT.dx;
      cur.dy = CALIB_DEFAULT.dy;
      cur.scale = CALIB_DEFAULT.scale;
      cur.rot = CALIB_DEFAULT.rot;
      paint();
      deps.rerender();
    });
    btns.appendChild(zero);
    card.appendChild(btns);

    wrap.appendChild(card);
  }

  const all = el('button', 'admBtn bad', 'Сбросить все поправки');
  all.addEventListener('click', () => {
    for (const id of Object.keys(loadCalibMap())) resetCalib(id);
    deps.rerender();
  });
  wrap.appendChild(all);

  wrap.appendChild(
    note('поправка действует в бою, в профиле и в «Носителях» — там, где рисуется спрайт вместо рига.')
  );

  void chosen;
  return wrap;
}
