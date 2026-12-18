import { ENEMIES, HEROES } from '../../sim/content';
import { loadSprites, setSprite, spriteCount } from '../../sim/spriteStore';
import { inspectSprite } from '../sprite';
import { el, note, row } from '../fields';

export interface AssetsDeps {
  rerender(): void;
}

export function tabAssets(deps: AssetsDeps): HTMLElement {
  const wrap = el('div');
  let filter = 'all';

  wrap.appendChild(
    note(
      'спрайт кладётся в опись и остаётся запасным контуром или ригом, если не загрузился. требования: 256×256, альфа, персонаж внутри 80%, до 400 КБ.'
    )
  );

  const head = el('div', 'admBar');
  head.style.position = 'static';
  const sel = el('select', 'admInput');
  for (const v of ['all', 'enemy', 'hero']) {
    const o = el('option', '', v === 'all' ? 'все' : v === 'enemy' ? 'сущности' : 'носители');
    o.value = v;
    if (v === filter) o.selected = true;
    sel.appendChild(o);
  }
  sel.addEventListener('change', () => {
    filter = sel.value;
    deps.rerender();
  });
  head.appendChild(sel);
  head.appendChild(note(`загружено спрайтов: ${spriteCount()}`));
  wrap.appendChild(head);

  const items: { id: string; name: string; kind: 'enemy' | 'hero' }[] = [
    ...ENEMIES.map((e) => ({ id: e.id, name: e.name, kind: 'enemy' as const })),
    ...HEROES.map((hh) => ({ id: hh.id, name: hh.name, kind: 'hero' as const })),
  ];

  const sprites = loadSprites();

  for (const it of items) {
    if (filter !== 'all' && filter !== it.kind) continue;

    const card = el('div', 'admCheck');
    card.appendChild(note(`${it.kind === 'enemy' ? 'сущность' : 'носитель'} · ${it.id}`));
    card.appendChild(note(it.name));

    const preview = el('canvas', 'admPreview');
    preview.width = 96;
    preview.height = 96;
    preview.style.width = '96px';
    preview.style.height = 'auto';
    card.appendChild(preview);

    const paint = (): void => {
      const g = preview.getContext('2d');
      if (!g) return;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, 96, 96);
      g.fillStyle = '#070A10';
      g.fillRect(0, 0, 96, 96);
      const url = loadSprites()[it.id];
      if (!url) {
        g.strokeStyle = '#2A3446';
        g.strokeRect(12, 12, 72, 72);
        g.fillStyle = '#5D6C80';
        g.font = '9px ui-monospace, monospace';
        g.fillText('нет спрайта', 18, 52);
        return;
      }
      const G = globalThis as unknown as { Image?: new () => HTMLImageElement };
      if (!G.Image) return;
      const img = new G.Image();
      img.onload = () => g.drawImage(img, 0, 0, 96, 96);
      img.src = url;
    };
    paint();

    const file = el('input', 'admInput');
    file.type = 'file';
    file.accept = 'image/png,image/webp';
    file.addEventListener('change', () => {
      const f = file.files?.[0];
      if (!f) return;
      void inspectSprite(f)
        .then((res) => {
          const box = el('div');
          for (const c of res.checks) {
            box.appendChild(note(`${c.ok ? 'ок' : 'нет'} · ${c.code} · ${c.message}`));
          }
          if (res.ok) {
            setSprite(it.id, res.dataUrl);
            box.appendChild(note('спрайт принят'));
            paint();
          } else {
            box.appendChild(note('загрузка отклонена'));
          }
          card.appendChild(box);
        })
        .catch(() => card.appendChild(note('файл не читается')));
    });
    card.appendChild(row('Файл', file));

    const rm = el('button', 'admBtn bad', 'Убрать спрайт');
    rm.addEventListener('click', () => {
      setSprite(it.id, null);
      paint();
    });
    card.appendChild(rm);
    card.appendChild(note(sprites[it.id] ? 'есть свой спрайт' : 'рисуется кодом'));
    wrap.appendChild(card);
  }

  return wrap;
}
