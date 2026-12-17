import { ATTACKS, ACTIVES, BOSSES, CODEX_BY_ID, CONTENT_VERSION, HEROES, MODES, PALETTES } from '../sim/content';
import { BEHAVIORS } from '../sim/behavior';
import { AdminDraft } from './draft';
import { renderReportHtml, type Report } from './report';
import { el, label, note, numInput, rangeInput, row, selInput, tagsInput, txtInput } from './fields';
import { inspectSprite } from './sprite';
import { drawRig } from '../render/rig';
import { getSprite } from '../render/sprites';
import type { EnemyDef, HeroDef, PaletteDef } from '../sim/types';

type AdminTab = 'enemies' | 'heroes' | 'cards' | 'matrix' | 'modifiers' | 'publish';

const FAMILIES = ['malware', 'garbage', 'daemons', 'threads', 'bots', 'firewall', 'glitch', 'cryptid', 'admin'];
const TIERS = ['trash', 'normal', 'elite', 'miniboss'];
const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'mythic'];
const CATS = ['weapon', 'area', 'mobility', 'defense', 'element', 'economy', 'summon', 'control', 'cursed', 'ultimate'];
const BEHAVIOR_IDS = BEHAVIORS.map((b) => b.id);
const HEADS = ['hex', 'dot', 'ring', 'poly'];
const TORSOS = ['taper', 'block', 'thin'];
const CORES = ['ring', 'dot', 'broken'];

const ENEMY_TABS = [
  'Основное', 'Спрайт', 'Форма', 'Хитбокс', 'Поведение',
  'Баланс', 'Характеристики', 'Кодекс', 'Публикация',
];

const HERO_TABS = ['Основное', 'Риг', 'Спрайт', 'Баланс', 'Публикация'];

const FALLBACK: PaletteDef = { id: 'ash', main: '#9AA7B8', accent: '#E6EDF3', dark: '#1B2233' };

function paletteOf(id: string): PaletteDef {
  return PALETTES.find((p) => p.id === id) ?? FALLBACK;
}

function injectStyle(): void {
  if (document.getElementById('admStyle')) return;
  const st = document.createElement('style');
  st.id = 'admStyle';
  st.textContent = `
  .adminHost { color:#E6EDF3; font-family: ui-monospace, monospace; font-size:13px; }
  .admBar { position:sticky; top:0; display:flex; gap:8px; align-items:center; padding:10px 12px;
    background:#0B0E14; border-bottom:1px solid #1B2233; z-index:3; flex-wrap:wrap; }
  .admBar .grow { flex:1; min-width:120px; }
  .admBtn { min-height:40px; padding:0 12px; border-radius:6px; border:1px solid #2A3446;
    background:#121826; color:#E6EDF3; font-size:13px; font-family:inherit; }
  .admBtn.primary { border-color:rgba(57,255,136,.5); background:rgba(57,255,136,.1); }
  .admBtn.bad { border-color:rgba(255,46,136,.5); background:rgba(255,46,136,.1); }
  .admBtn[disabled] { opacity:.4; }
  .admTabs { display:flex; gap:6px; padding:8px 12px; border-bottom:1px solid #1B2233; overflow-x:auto; }
  .admTab { padding:8px 12px; border-radius:6px; border:1px solid #2A3446; background:transparent;
    color:#E6EDF3; white-space:nowrap; font-family:inherit; font-size:12px; }
  .admTab.on { border-color:rgba(57,255,136,.5); background:rgba(57,255,136,.1); }
  .admBody { padding:12px; display:grid; gap:12px; }
  .admGrid { display:grid; grid-template-columns:repeat(auto-fill,minmax(150px,1fr)); gap:8px; }
  .admEnt { text-align:left; padding:10px; border-radius:6px; border:1px solid #2A3446;
    background:#121826; color:#E6EDF3; display:grid; gap:4px; font-family:inherit; }
  .admEnt .id { font-size:10px; opacity:.5; }
  .admEnt .meta { font-size:10px; opacity:.65; }
  .admOverlay { position:fixed; inset:0; z-index:30; background:rgba(11,14,20,.98); overflow:auto; }
  .admModalBar { position:sticky; top:0; display:flex; gap:8px; align-items:center; padding:10px 12px;
    background:#0B0E14; border-bottom:1px solid #1B2233; z-index:2; }
  .admRow { display:grid; grid-template-columns:120px 1fr; gap:8px; align-items:center; }
  .admLabel { font-size:11px; opacity:.6; }
  .admInput { width:100%; min-height:36px; padding:6px 8px; border-radius:6px; border:1px solid #2A3446;
    background:#0F1420; color:#E6EDF3; font-family:inherit; font-size:13px; }
  .admSection { margin-top:10px; font-size:11px; letter-spacing:.16em; opacity:.5; text-transform:uppercase; }
  .admNote { font-size:11px; opacity:.55; line-height:1.5; }
  .admRange { display:flex; gap:8px; align-items:center; }
  .admRangeOut { min-width:36px; text-align:right; font-size:12px; opacity:.7; }
  .admPreview { display:block; margin:8px 0; background:#0F1420; border:1px solid #1B2233; border-radius:8px; }
  .admReportHead { display:flex; gap:12px; align-items:center; margin-bottom:8px; }
  .admVerdict { font-size:12px; letter-spacing:.12em; padding:4px 8px; border-radius:4px; }
  .admVerdict.ok { background:rgba(57,255,136,.14); color:#39FF88; }
  .admVerdict.bad { background:rgba(255,46,136,.14); color:#FF2E88; }
  .admVer { font-size:11px; opacity:.6; }
  .admGates { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:8px; }
  .admGate { font-size:10px; padding:3px 6px; border-radius:4px; border:1px solid #2A3446; opacity:.8; }
  .admGate.fail { border-color:rgba(255,46,136,.6); color:#FF2E88; }
  .admCheck { padding:8px; border-radius:6px; border:1px solid #1B2233; margin-bottom:6px; background:#0F1420; }
  .admChecks.blocker .admCheck { border-color:rgba(255,46,136,.4); }
  .admChecks.warning .admCheck { border-color:rgba(232,196,106,.4); }
  .admCode { font-size:10px; opacity:.6; letter-spacing:.1em; }
  .admMsg { margin-top:3px; }
  .admWhere { font-size:10px; opacity:.45; margin-top:3px; }
  .admFix { font-size:11px; color:#39FF88; margin-top:3px; }
  .admImpact { font-size:10px; opacity:.5; margin-top:3px; }
  .admDiff { display:grid; gap:4px; margin-top:8px; }
  .admDiffRow { font-size:11px; opacity:.7; }
  .admDiffRow.add { color:#39FF88; }
  .admDiffRow.remove { color:#FF2E88; }
  .admTable { width:100%; border-collapse:collapse; font-size:11px; }
  .admTable td, .admTable th { border:1px solid #1B2233; padding:4px 6px; text-align:center; }
  .admTable th { opacity:.6; font-weight:400; }
  .admSpriteOk { color:#39FF88; } .admSpriteBad { color:#FF2E88; }
  `;
  document.head.appendChild(st);
}

export function mountAdmin(
  host: HTMLElement,
  opts: { onClose: () => void }
): { open(): void; close(): void } {
  injectStyle();

  let draft = AdminDraft.load();
  let tab: AdminTab = 'enemies';
  let report: Report | null = null;
  let filterFamily = 'all';

  function render(): void {
    host.innerHTML = '';

    const bar = el('div', 'admBar');
    bar.appendChild(el('div', 'grow', `ОПИСЬ · админка · контент v${CONTENT_VERSION}`));

    const btnCheck = el('button', 'admBtn', 'Проверить');
    btnCheck.addEventListener('click', () => {
      report = draft.validate();
      render();
    });

    const btnPublish = el('button', 'admBtn primary', 'Принять изменения');
    btnPublish.addEventListener('click', () => {
      const res = draft.publish();
      report = res.report;
      render();
    });

    const btnRollback = el('button', 'admBtn', 'Откатить');
    btnRollback.disabled = !draft.canRollback();
    btnRollback.addEventListener('click', () => {
      draft.rollback();
      report = draft.validate();
      render();
    });

    const btnClose = el('button', 'admBtn bad', 'Закрыть');
    btnClose.addEventListener('click', () => opts.onClose());

    bar.appendChild(btnCheck);
    bar.appendChild(btnPublish);
    bar.appendChild(btnRollback);
    bar.appendChild(btnClose);
    host.appendChild(bar);

    const tabs = el('div', 'admTabs');
    const tabDefs: [AdminTab, string][] = [
      ['enemies', 'Сущности'],
      ['heroes', 'Носители'],
      ['cards', 'Карты'],
      ['matrix', 'Матрица стихий'],
      ['modifiers', 'Модификаторы'],
      ['publish', 'Публикация'],
    ];
    for (const [id, name] of tabDefs) {
      const b = el('button', `admTab ${tab === id ? 'on' : ''}`, name);
      b.addEventListener('click', () => {
        tab = id;
        render();
      });
      tabs.appendChild(b);
    }
    host.appendChild(tabs);

    const body = el('div', 'admBody');
    if (tab === 'enemies') body.appendChild(renderEnemies());
    else if (tab === 'heroes') body.appendChild(renderHeroes());
    else if (tab === 'cards') body.appendChild(renderCards());
    else if (tab === 'matrix') body.appendChild(renderMatrix());
    else if (tab === 'modifiers') body.appendChild(renderModifiers());
    else body.appendChild(renderPublish());
    host.appendChild(body);
  }

  function renderEnemies(): HTMLElement {
    const wrap = el('div');
    const merged = draft.merged().enemies;

    const filt = el('div', 'admBar');
    filt.style.position = 'static';
    filt.appendChild(
      selInput(filterFamily, ['all', ...FAMILIES], (v) => {
        filterFamily = v;
        render();
      })
    );
    filt.appendChild(note(`в описи: ${merged.length} · боссов в реестре: ${BOSSES.length} · атак: ${ATTACKS.length}`));
    wrap.appendChild(filt);

    const grid = el('div', 'admGrid');
    for (const e of merged) {
      if (filterFamily !== 'all' && e.family !== filterFamily) continue;
      const b = el('button', 'admEnt');
      b.appendChild(el('div', '', e.name));
      b.appendChild(el('div', 'id', e.id));
      b.appendChild(
        el('div', 'meta', `${e.family} · ${e.tier} · ${draft.pack.spriteMode[e.id] === 'uploaded' ? 'спрайт' : 'контур'}`)
      );
      b.addEventListener('click', () => openEnemy(e.id));
      grid.appendChild(b);
    }
    wrap.appendChild(grid);

    const addBtn = el('button', 'admBtn', '+ новая сущность');
    addBtn.addEventListener('click', () => {
      const id = `new_${Math.random().toString(36).slice(2, 8)}`;
      const def: EnemyDef = {
        id,
        name: 'Новая сущность',
        family: 'malware',
        tier: 'trash',
        hp: 20,
        speed: 60,
        dmg: 4,
        radius: 16,
        xp: 2,
        bits: 2,
        tags: ['element.void'],
        color: '#FF2E88',
        behavior: 'seek_direct',
        form: { symmetry: 6, jitter: 12, spikes: 0, spin: 0.4 },
      };
      draft.addEnemy(def);
      render();
      openEnemy(id);
    });
    wrap.appendChild(addBtn);
    return wrap;
  }

  function renderHeroes(): HTMLElement {
    const wrap = el('div');
    const merged = draft.merged().heroes;
    wrap.appendChild(
      note(`носителей в описи: ${merged.length} · архетипов 10 · активов ${ACTIVES.length} · палитр ${PALETTES.length}`)
    );

    const grid = el('div', 'admGrid');
    for (const hh of merged) {
      const b = el('button', 'admEnt');
      b.appendChild(el('div', '', hh.name));
      b.appendChild(el('div', 'id', hh.id));
      b.appendChild(
        el('div', 'meta', `${hh.archetype} · ${hh.rarity} · ${draft.pack.spriteMode[hh.id] === 'uploaded' ? 'спрайт' : 'риг'}`)
      );
      b.addEventListener('click', () => openHero(hh.id));
      grid.appendChild(b);
    }
    wrap.appendChild(grid);
    return wrap;
  }

  function renderCards(): HTMLElement {
    const wrap = el('div');
    const merged = draft.merged().cards;
    const grid = el('div', 'admGrid');
    for (const c of merged) {
      const b = el('button', 'admEnt');
      b.appendChild(el('div', '', c.name));
      b.appendChild(el('div', 'id', c.id));
      b.appendChild(el('div', 'meta', `${c.cat} · ${c.rarity} · вес ${c.weight}`));
      b.addEventListener('click', () => openCard(c.id));
      grid.appendChild(b);
    }
    wrap.appendChild(grid);
    return wrap;
  }

  function openCard(id: string): void {
    const card = draft.merged().cards.find((c) => c.id === id);
    if (!card) return;

    const ov = el('div', 'admOverlay');
    const bar = el('div', 'admModalBar');
    bar.appendChild(el('div', 'grow', card.name));
    const save = el('button', 'admBtn primary', 'Готово');
    save.addEventListener('click', () => {
      ov.remove();
      render();
    });
    bar.appendChild(save);
    ov.appendChild(bar);

    const body = el('div', 'admBody');
    body.appendChild(label('Основное'));
    body.appendChild(row('Имя', txtInput(card.name, (v) => draft.patchCard(id, { name: v }))));
    body.appendChild(row('Категория', selInput(card.cat, CATS, (v) => draft.patchCard(id, { cat: v as typeof card.cat }))));
    body.appendChild(row('Редкость', selInput(card.rarity, RARITIES, (v) => draft.patchCard(id, { rarity: v as typeof card.rarity }))));
    body.appendChild(row('Описание', txtInput(card.desc, (v) => draft.patchCard(id, { desc: v }))));

    body.appendChild(label('Баланс'));
    body.appendChild(row('Вес', numInput(card.weight, 0, 10000, 1, (v) => draft.patchCard(id, { weight: v }))));
    body.appendChild(row('Стаков', numInput(card.stack, 1, 20, 1, (v) => draft.patchCard(id, { stack: v }))));
    body.appendChild(row('С уровня', numInput(card.minLevel, 1, 30, 1, (v) => draft.patchCard(id, { minLevel: v }))));
    body.appendChild(row('Теги', tagsInput(card.tags, (v) => draft.patchCard(id, { tags: v }))));

    body.appendChild(label('Эффекты (JSON)'));
    const ta = el('textarea', 'admInput');
    ta.rows = 6;
    ta.value = JSON.stringify(card.ops, null, 2);
    ta.addEventListener('change', () => {
      try {
        draft.patchCard(id, { ops: JSON.parse(ta.value) as typeof card.ops });
        ta.style.borderColor = '#2A3446';
      } catch {
        ta.style.borderColor = '#FF2E88';
      }
    });
    body.appendChild(ta);
    body.appendChild(note('Формат: [{"stat":"dmg","op":"mul","value":1.12}]'));

    ov.appendChild(body);
    host.appendChild(ov);
  }

  function openEnemy(id: string): void {
    const merged = draft.merged().enemies;
    const def = merged.find((e) => e.id === id);
    if (!def) return;

    let activeTab = 0;
    const ov = el('div', 'admOverlay');

    const bar = el('div', 'admModalBar');
    bar.appendChild(el('div', 'grow', def.name));
    const checkBtn = el('button', 'admBtn', 'Проверить');
    checkBtn.addEventListener('click', () => {
      report = draft.validate();
      render();
    });
    const done = el('button', 'admBtn primary', 'Готово');
    done.addEventListener('click', () => {
      ov.remove();
      render();
    });
    bar.appendChild(checkBtn);
    bar.appendChild(done);
    ov.appendChild(bar);

    const tabs = el('div', 'admTabs');
    const body = el('div', 'admBody');

    function redrawBody(): void {
      body.innerHTML = '';
      const fresh = draft.merged().enemies.find((e) => e.id === id) ?? def;
      if (activeTab === 0) body.appendChild(tabBasic(fresh));
      else if (activeTab === 1) body.appendChild(tabSprite(fresh.id, fresh.color, previewFor(fresh)));
      else if (activeTab === 2) body.appendChild(tabForm(fresh));
      else if (activeTab === 3) body.appendChild(tabHitbox(fresh));
      else if (activeTab === 4) body.appendChild(tabBehavior(fresh));
      else if (activeTab === 5) body.appendChild(tabBalance(fresh));
      else if (activeTab === 6) body.appendChild(tabStats(fresh));
      else if (activeTab === 7) body.appendChild(tabCodex(fresh.id));
      else body.appendChild(tabPublishEntity(fresh));
    }

    ENEMY_TABS.forEach((name, i) => {
      const b = el('button', `admTab ${i === activeTab ? 'on' : ''}`, name);
      b.addEventListener('click', () => {
        activeTab = i;
        tabs.querySelectorAll('.admTab').forEach((n, k) => n.classList.toggle('on', k === i));
        redrawBody();
      });
      tabs.appendChild(b);
    });

    ov.appendChild(tabs);
    ov.appendChild(body);
    redrawBody();
    host.appendChild(ov);
  }

  function openHero(id: string): void {
    const merged = draft.merged().heroes;
    const def = merged.find((hh) => hh.id === id);
    if (!def) return;

    let activeTab = 0;
    const ov = el('div', 'admOverlay');

    const bar = el('div', 'admModalBar');
    bar.appendChild(el('div', 'grow', def.name));
    const checkBtn = el('button', 'admBtn', 'Проверить');
    checkBtn.addEventListener('click', () => {
      report = draft.validate();
      render();
    });
    const done = el('button', 'admBtn primary', 'Готово');
    done.addEventListener('click', () => {
      ov.remove();
      render();
    });
    bar.appendChild(checkBtn);
    bar.appendChild(done);
    ov.appendChild(bar);

    const tabs = el('div', 'admTabs');
    const body = el('div', 'admBody');

    function redrawBody(): void {
      body.innerHTML = '';
      const fresh = draft.merged().heroes.find((x) => x.id === id) ?? def;
      if (activeTab === 0) body.appendChild(heroBasic(fresh));
      else if (activeTab === 1) body.appendChild(heroRig(fresh));
      else if (activeTab === 2) body.appendChild(tabSprite(fresh.id, paletteOf(fresh.rig.palette).main, heroPreview(fresh)));
      else if (activeTab === 3) body.appendChild(heroBalance(fresh));
      else body.appendChild(heroPublish(fresh));
    }

    HERO_TABS.forEach((name, i) => {
      const b = el('button', `admTab ${i === activeTab ? 'on' : ''}`, name);
      b.addEventListener('click', () => {
        activeTab = i;
        tabs.querySelectorAll('.admTab').forEach((n, k) => n.classList.toggle('on', k === i));
        redrawBody();
      });
      tabs.appendChild(b);
    });

    ov.appendChild(tabs);
    ov.appendChild(body);
    redrawBody();
    host.appendChild(ov);
  }

  function previewFor(e: EnemyDef): (canvas: HTMLCanvasElement) => void {
    return (canvas: HTMLCanvasElement) => {
      const g = canvas.getContext('2d');
      if (!g) return;
      g.clearRect(0, 0, canvas.width, canvas.height);
      g.fillStyle = '#0F1420';
      g.fillRect(0, 0, canvas.width, canvas.height);

      const url = draft.pack.sprites[e.id];
      const mode = draft.pack.spriteMode[e.id] ?? 'procedural';
      if (mode === 'uploaded' && url) {
        const img = getSprite(url);
        if (img) {
          g.drawImage(img, 0, 0, canvas.width, canvas.height);
          return;
        }
      }

      const cx = canvas.width / 2;
      const cy = canvas.height / 2 - 10;
      const r = Math.min(canvas.width, canvas.height) * 0.28;
      const n = Math.max(3, Math.round(e.form.symmetry));
      g.beginPath();
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const j = 1 + Math.sin(e.id.length * 31 + i * 7) * 0.5 * (e.form.jitter / 100);
        const px = cx + Math.cos(a) * r * j;
        const py = cy + Math.sin(a) * r * j;
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.closePath();
      g.strokeStyle = e.color;
      g.lineWidth = 3;
      g.stroke();

      for (let i = 0; i < Math.round(e.form.spikes); i++) {
        const a = (i / Math.max(1, e.form.spikes)) * Math.PI * 2;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        g.lineTo(cx + Math.cos(a) * r * 1.45, cy + Math.sin(a) * r * 1.45);
        g.stroke();
      }

      g.fillStyle = e.color;
      g.beginPath();
      g.arc(cx, cy, 6, 0, Math.PI * 2);
      g.fill();

      g.fillStyle = 'rgba(230,237,243,0.35)';
      g.font = '12px ui-monospace, monospace';
      g.fillText(e.id, 10, canvas.height - 12);
    };
  }

  function heroPreview(hh: HeroDef): (canvas: HTMLCanvasElement) => void {
    return (canvas: HTMLCanvasElement) => {
      const g = canvas.getContext('2d');
      if (!g) return;
      g.clearRect(0, 0, canvas.width, canvas.height);
      g.fillStyle = '#0F1420';
      g.fillRect(0, 0, canvas.width, canvas.height);

      const url = draft.pack.sprites[hh.id];
      const mode = draft.pack.spriteMode[hh.id] ?? 'procedural';
      if (mode === 'uploaded' && url) {
        const img = getSprite(url);
        if (img) {
          g.drawImage(img, 0, 0, canvas.width, canvas.height);
          return;
        }
      }

      const pal = paletteOf(hh.rig.palette);
      drawRig(g, hh.rig, pal, {
        x: canvas.width / 2,
        y: canvas.height / 2 + 10,
        scale: 3.2,
        tMs: 0,
        moving: false,
        alpha: 1,
        flash: 0,
      });

      g.fillStyle = 'rgba(230,237,243,0.35)';
      g.font = '12px ui-monospace, monospace';
      g.fillText(hh.id, 10, canvas.height - 12);
    };
  }

  function spriteBlock(
    id: string,
    preview: (canvas: HTMLCanvasElement) => void,
    color: string
  ): HTMLElement {
    const w = el('div');
    w.appendChild(label('Спрайт'));
    const mode = draft.pack.spriteMode[id] ?? 'procedural';
    w.appendChild(note(`режим отрисовки: ${mode === 'uploaded' ? 'спрайт' : 'контур / риг'}`));

    const canvas = el('canvas', 'admPreview');
    canvas.width = 256;
    canvas.height = 256;
    preview(canvas);
    w.appendChild(canvas);

    const file = el('input', 'admInput');
    file.type = 'file';
    file.accept = 'image/png,image/webp';
    const checksBox = el('div');

    file.addEventListener('change', () => {
      const f = file.files?.[0];
      if (!f) return;
      void inspectSprite(f)
        .then((res) => {
          checksBox.innerHTML = '';
          for (const c of res.checks) {
            const line = el('div', 'admCheck');
            line.appendChild(el('div', 'admCode', c.code));
            line.appendChild(el('div', c.ok ? 'admSpriteOk' : 'admSpriteBad', c.message));
            checksBox.appendChild(line);
          }
          if (res.ok) {
            draft.setSprite(id, res.dataUrl);
            checksBox.appendChild(note('спрайт принят, контур остаётся запасным'));
            preview(canvas);
          } else {
            checksBox.appendChild(note('загрузка отклонена: исправь замечания выше'));
          }
        })
        .catch(() => {
          checksBox.innerHTML = '';
          checksBox.appendChild(note('файл не читается: нужен PNG или WebP'));
        });
    });

    w.appendChild(row('Файл', file));
    w.appendChild(checksBox);

    const remove = el('button', 'admBtn bad', 'Убрать спрайт');
    remove.addEventListener('click', () => {
      draft.setSprite(id, null);
      checksBox.innerHTML = '';
      preview(canvas);
    });
    w.appendChild(remove);
    w.appendChild(note(`цвет контура: ${color} · условия: 256×256, альфа, персонаж в 80%, до 400 КБ`));
    return w;
  }

  function tabSprite(id: string, color: string, preview: (canvas: HTMLCanvasElement) => void): HTMLElement {
    return spriteBlock(id, preview, color);
  }

  function tabBasic(e: EnemyDef): HTMLElement {
    const w = el('div');
    w.appendChild(label('Основное'));
    w.appendChild(row('Имя', txtInput(e.name, (v) => draft.patchEnemy(e.id, { name: v }))));
    w.appendChild(row('Семейство', selInput(e.family, FAMILIES, (v) => draft.patchEnemy(e.id, { family: v as EnemyDef['family'] }))));
    w.appendChild(row('Тир', selInput(e.tier, TIERS, (v) => draft.patchEnemy(e.id, { tier: v as EnemyDef['tier'] }))));
    w.appendChild(row('Цвет', txtInput(e.color, (v) => draft.patchEnemy(e.id, { color: v }))));
    w.appendChild(note('Идентификатор не меняется: на него ссылаются режимы и кодекс.'));
    return w;
  }

  function tabForm(e: EnemyDef): HTMLElement {
    const w = el('div');
    w.appendChild(label('Форма кодом'));
    const canvas = el('canvas', 'admPreview');
    canvas.width = 256;
    canvas.height = 256;
    const paint = previewFor(e);
    paint(canvas);
    w.appendChild(canvas);

    const upd = (patch: Partial<EnemyDef['form']>): void => {
      const cur = draft.merged().enemies.find((x) => x.id === e.id)?.form ?? e.form;
      const next = { ...cur, ...patch };
      draft.patchEnemy(e.id, { form: next });
      paint(canvas);
    };

    w.appendChild(row('Симметрия', rangeInput(e.form.symmetry, 3, 12, 1, (v) => upd({ symmetry: v }))));
    w.appendChild(row('Дрожание, %', rangeInput(e.form.jitter, 0, 45, 1, (v) => upd({ jitter: v }))));
    w.appendChild(row('Шипы', rangeInput(e.form.spikes, 0, 12, 1, (v) => upd({ spikes: v }))));
    w.appendChild(row('Вращение', rangeInput(e.form.spin, 0, 2, 0.1, (v) => upd({ spin: v }))));
    w.appendChild(note('Форма — запасной вариант: если спрайт не загружен, игра рисует контур.'));
    return w;
  }

  function tabHitbox(e: EnemyDef): HTMLElement {
    const w = el('div');
    w.appendChild(label('Хитбокс'));
    w.appendChild(row('Радиус', numInput(e.radius, 4, 120, 1, (v) => draft.patchEnemy(e.id, { radius: v }))));
    w.appendChild(note('Пока круг по радиусу. Полигон и точка опоры — позже.'));
    return w;
  }

  function tabBehavior(e: EnemyDef): HTMLElement {
    const w = el('div');
    w.appendChild(label('Поведение'));
    w.appendChild(
      row(
        'Пресет',
        selInput(e.behavior ?? 'seek_direct', BEHAVIOR_IDS, (v) =>
          draft.patchEnemy(e.id, { behavior: v as EnemyDef['behavior'] })
        )
      )
    );
    const list = el('div', 'admCheck');
    for (const b of BEHAVIORS) {
      list.appendChild(
        note(
          `${b.id} · скорость ×${b.speedMul} · дистанция ${b.keepDist}${b.shot ? ' · стрельба' : ''}${
            b.dash ? ' · рывок' : ''
          }${b.spawnOnDeath ? ' · делится' : ''}`
        )
      );
    }
    w.appendChild(list);
    w.appendChild(note('Пресеты общие для всех сущностей: правка поведения меняет тысячи врагов сразу.'));
    return w;
  }

  function tabBalance(e: EnemyDef): HTMLElement {
    const w = el('div');
    w.appendChild(label('Баланс'));
    w.appendChild(row('HP', numInput(e.hp, 1, 5000, 1, (v) => draft.patchEnemy(e.id, { hp: v }))));
    w.appendChild(row('Скорость', numInput(e.speed, 0, 400, 1, (v) => draft.patchEnemy(e.id, { speed: v }))));
    w.appendChild(row('Урон', numInput(e.dmg, 0, 500, 1, (v) => draft.patchEnemy(e.id, { dmg: v }))));
    w.appendChild(row('Опыт', numInput(e.xp, 0, 500, 1, (v) => draft.patchEnemy(e.id, { xp: v }))));
    w.appendChild(row('Биты', numInput(e.bits, 0, 500, 1, (v) => draft.patchEnemy(e.id, { bits: v }))));
    return w;
  }

  function tabStats(e: EnemyDef): HTMLElement {
    const w = el('div');
    w.appendChild(label('Характеристики и теги'));
    w.appendChild(row('Теги', tagsInput(e.tags, (v) => draft.patchEnemy(e.id, { tags: v }))));
    w.appendChild(note('Теги управляют матрицей стихий и модификаторами: element.fire, element.ice, terrain.ash.'));
    w.appendChild(note('Масса и предрасположенности настраиваются в разделе «Модификаторы».'));
    return w;
  }

  function tabCodex(id: string): HTMLElement {
    const w = el('div');
    w.appendChild(label('Кодекс'));
    const entry = CODEX_BY_ID.get(id);
    if (!entry) {
      w.appendChild(note('Запись не найдена: сущность не попала в опись.'));
      return w;
    }
    w.appendChild(note(`номер: ${entry.number} · тип: ${entry.kind} · семейство: ${entry.family}`));
    w.appendChild(note(`открытие: ${entry.unlock.type} = ${String(entry.unlock.value)}`));
    w.appendChild(row('Строка 1', txtInput(entry.lines[0], (v) => draft.setCodexLine(id, 0, v))));
    w.appendChild(row('Строка 2', txtInput(entry.lines[1], (v) => draft.setCodexLine(id, 1, v))));
    w.appendChild(note('До 90 знаков на строку. Тон сухой, без эпитетов.'));
    return w;
  }

  function tabPublishEntity(e: EnemyDef): HTMLElement {
    const w = el('div');
    w.appendChild(label('Публикация'));
    w.appendChild(note(`сущность: ${e.id}`));
    w.appendChild(note(`версия контента: ${draft.pack.version}`));
    const del = el('button', 'admBtn bad', 'Удалить сущность');
    del.addEventListener('click', () => {
      draft.removeEnemy(e.id);
      render();
    });
    w.appendChild(del);
    w.appendChild(note('Удаление проверяется гейтом G-REF-01: если на сущность ссылается режим, публикация заблокируется.'));
    return w;
  }

  function heroBasic(hh: HeroDef): HTMLElement {
    const w = el('div');
    w.appendChild(label('Основное'));
    w.appendChild(note(`архетип: ${hh.archetype} · индекс ${hh.index} · ${hh.rarity} · тег ${hh.tag}`));
    w.appendChild(row('Имя', txtInput(hh.name, (v) => draft.patchHero(hh.id, { name: v }))));
    w.appendChild(row('Лор 1', txtInput(hh.lore[0], (v) => draft.patchHero(hh.id, { lore: [v, hh.lore[1]] }))));
    w.appendChild(row('Лор 2', txtInput(hh.lore[1], (v) => draft.patchHero(hh.id, { lore: [hh.lore[0], v] }))));
    w.appendChild(row('Актив', selInput(hh.activeId, ACTIVES.map((a) => a.id), (v) => draft.patchHero(hh.id, { activeId: v }))));
    w.appendChild(note('Актив — одна кнопка в забеге. Меняется без кода.'));
    return w;
  }

  function heroRig(hh: HeroDef): HTMLElement {
    const w = el('div');
    w.appendChild(label('Риг'));
    const canvas = el('canvas', 'admPreview');
    canvas.width = 256;
    canvas.height = 300;
    const paint = heroPreview(hh);
    paint(canvas);
    w.appendChild(canvas);

    const cur = draft.merged().heroes.find((x) => x.id === hh.id) ?? hh;
    const upd = (patch: Partial<HeroDef['rig']>): void => {
      const next = { ...cur.rig, ...patch };
      draft.patchHero(hh.id, { rig: next });
      paint(canvas);
    };

    w.appendChild(row('Голова', selInput(cur.rig.head, HEADS, (v) => upd({ head: v as HeroDef['rig']['head'] }))));
    w.appendChild(row('Торс', selInput(cur.rig.torso, TORSOS, (v) => upd({ torso: v as HeroDef['rig']['torso'] }))));
    w.appendChild(row('Ядро', selInput(cur.rig.core, CORES, (v) => upd({ core: v as HeroDef['rig']['core'] }))));
    w.appendChild(row('Палитра', selInput(cur.rig.palette, PALETTES.map((pp) => pp.id), (v) => upd({ palette: v }))));
    w.appendChild(row('Конечностей', rangeInput(cur.rig.limbs, 2, 4, 1, (v) => upd({ limbs: v }))));
    w.appendChild(row('Рост', rangeInput(cur.rig.height, 0.85, 1.15, 0.01, (v) => upd({ height: v }))));
    w.appendChild(row('Плечи', rangeInput(cur.rig.shoulders, 0.8, 1.35, 0.01, (v) => upd({ shoulders: v }))));
    w.appendChild(row('Качание', rangeInput(cur.rig.sway, 0, 12, 1, (v) => upd({ sway: v }))));
    w.appendChild(row('Шаг', rangeInput(cur.rig.stride, 0, 40, 1, (v) => upd({ stride: v }))));
    w.appendChild(row('Дыхание', rangeInput(cur.rig.bob, 0, 8, 1, (v) => upd({ bob: v }))));
    w.appendChild(note('Спрайт подключается на вкладке «Спрайт» и заменяет риг, риг остаётся запасным.'));
    return w;
  }

  function heroBalance(hh: HeroDef): HTMLElement {
    const w = el('div');
    w.appendChild(label('Баланс'));
    const cur = draft.merged().heroes.find((x) => x.id === hh.id) ?? hh;
    const stats: [keyof HeroDef['stats'], string, number, number, number][] = [
      ['hp', 'Оболочка', 20, 400, 1],
      ['speed', 'Ход', 20, 400, 1],
      ['dmg', 'Урон', 1, 400, 1],
      ['rate', 'Частота', 0.2, 8, 0.01],
      ['area', 'Площадь', 0.5, 6, 0.01],
      ['range', 'Радиус', 60, 900, 1],
      ['crit', 'Разрыв', 0, 0.75, 0.01],
      ['pickup', 'Сбор', 30, 400, 1],
      ['armor', 'Броня', 0, 0.85, 0.01],
      ['luck', 'Удача', -50, 100, 1],
      ['mass', 'Масса', 5, 400, 1],
      ['regen', 'Восстановление', 0, 50, 0.5],
    ];
    for (const [key, name, min, max, step] of stats) {
      w.appendChild(
        row(
          name,
          numInput(cur.stats[key], min, max, step, (v) =>
            draft.patchHero(hh.id, { stats: { ...cur.stats, [key]: v } })
          )
        )
      );
    }
    w.appendChild(note('Бюджет всех 50 носителей должен отличаться не более чем на 18% — это проверяется при публикации.'));
    return w;
  }

  function heroPublish(hh: HeroDef): HTMLElement {
    const w = el('div');
    w.appendChild(label('Публикация'));
    w.appendChild(note(`носитель: ${hh.id}`));
    w.appendChild(note(`версия контента: ${draft.pack.version}`));
    w.appendChild(note(`всего носителей: ${HEROES.length} · режимов: ${MODES.length}`));
    return w;
  }

  function renderMatrix(): HTMLElement {
    const w = el('div');
    w.appendChild(label('Матрица стихий'));
    const els = draft.pack.matrix.elements;
    const table = el('table', 'admTable');
    const head = el('tr');
    head.appendChild(el('th', '', 'атакующий ↓ / цель →'));
    for (const b of els) head.appendChild(el('th', '', b));
    table.appendChild(head);

    for (const a of els) {
      const tr = el('tr');
      tr.appendChild(el('td', '', a));
      for (const b of els) {
        const td = el('td');
        if (a === b) {
          td.textContent = '—';
        } else {
          const inp = numInput(draft.pack.matrix.vs[a]?.[b] ?? 1, 0.5, 2, 0.05, (v) => draft.setMatrixValue(a, b, v));
          inp.style.minHeight = '28px';
          inp.style.fontSize = '11px';
          td.appendChild(inp);
        }
        tr.appendChild(td);
      }
      table.appendChild(tr);
    }
    w.appendChild(table);
    w.appendChild(note('1.00 — нейтрально. Предел 0.50…2.00, средний по строке не выше 1.20.'));
    return w;
  }

  function renderModifiers(): HTMLElement {
    const w = el('div');
    w.appendChild(label('Модификаторы характеристик'));

    draft.pack.modifiers.forEach((rule, idx) => {
      const box = el('div', 'admCheck');
      box.appendChild(row('Правило', txtInput(rule.id, (v) => { draft.pack.modifiers[idx]!.id = v; })));
      box.appendChild(row('Заметка', txtInput(rule.note ?? '', (v) => { draft.pack.modifiers[idx]!.note = v; })));

      const whenTa = el('textarea', 'admInput');
      whenTa.rows = 3;
      whenTa.value = JSON.stringify(rule.when, null, 2);
      whenTa.addEventListener('change', () => {
        try {
          draft.pack.modifiers[idx]!.when = JSON.parse(whenTa.value) as Record<string, number | string>;
          whenTa.style.borderColor = '#2A3446';
        } catch {
          whenTa.style.borderColor = '#FF2E88';
        }
      });
      box.appendChild(row('Условия', whenTa));

      const applyTa = el('textarea', 'admInput');
      applyTa.rows = 4;
      applyTa.value = JSON.stringify(rule.apply, null, 2);
      applyTa.addEventListener('change', () => {
        try {
          draft.pack.modifiers[idx]!.apply = JSON.parse(applyTa.value) as typeof rule.apply;
          applyTa.style.borderColor = '#2A3446';
        } catch {
          applyTa.style.borderColor = '#FF2E88';
        }
      });
      box.appendChild(row('Действия', applyTa));

      const del = el('button', 'admBtn bad', 'Убрать правило');
      del.addEventListener('click', () => {
        draft.pack.modifiers.splice(idx, 1);
        render();
      });
      box.appendChild(del);
      w.appendChild(box);
    });

    const add = el('button', 'admBtn', '+ правило');
    add.addEventListener('click', () => {
      draft.pack.modifiers.push({
        id: `rule_${Math.random().toString(36).slice(2, 7)}`,
        note: '',
        when: { stat: 'mass', gte: 100 },
        apply: [{ stat: 'speed', op: 'mul', value: 0.9 }],
      });
      render();
    });
    w.appendChild(add);
    w.appendChild(note('Условия: stat, tag, attackerTag, targetTag, phase, hpPct, combo. Действия: add, mul, set.'));
    return w;
  }

  function renderPublish(): HTMLElement {
    const w = el('div');
    w.appendChild(label('Публикация'));
    const merged = draft.merged();
    w.appendChild(
      note(
        `опубликованная версия: v${draft.pack.version} · черновик: v${draft.pack.version + 1} · ` +
          `сущностей ${merged.enemies.length} · носителей ${merged.heroes.length} · карт ${merged.cards.length}`
      )
    );

    const btn = el('button', 'admBtn primary', 'Проверить и принять');
    btn.addEventListener('click', () => {
      const res = draft.publish();
      report = res.report;
      render();
    });
    w.appendChild(btn);

    if (report) {
      const box = el('div');
      box.innerHTML = renderReportHtml(report);
      w.appendChild(box);
    } else {
      w.appendChild(note('Нажми «Проверить», чтобы увидеть отчёт до применения.'));
    }
    return w;
  }

  return {
    open(): void {
      draft = AdminDraft.load();
      report = null;
      render();
    },
    close(): void {
      host.innerHTML = '';
    },
  };
}
