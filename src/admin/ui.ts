import {
  ACH, ARTIFACTS, ATTACKS, BASE_MODES, BOSSES, CARD_BY_ID,
  CODEX_BY_ID, CONTENT_VERSION, HEROES, MODES, PALETTES, STATUSES, TREE,
} from './bindings';
import { BEHAVIORS } from '../sim/behavior';
import { AdminDraft } from './draft';
import { renderReportHtml, type Report } from './report';
import { el, label, note, numInput, rangeInput, row, selInput, tagsInput, txtInput } from './fields';
import { inspectSprite } from './sprite';
import { drawRig } from '../render/rig';
import { getSprite } from '../render/sprites';
import {
  renderAnalyticsTab, renderLocaleTab, renderSeasonTab, renderThemeTab,
} from './panelExtra';
import seasonS01 from '../content/seasons/s01_rust_tide/season.json';
import type { SeasonDef } from '../sim/season';
import type { CampaignNode, EnemyDef, HeroDef, ModeDef, PaletteDef } from '../sim/types';

type AdminTab =
  | 'enemies' | 'heroes' | 'cards' | 'modes' | 'campaign'
  | 'tree' | 'achievements' | 'statuses' | 'wheel' | 'shop'
  | 'artifacts' | 'lottery' | 'season' | 'theme' | 'locale' | 'analytics'
  | 'matrix' | 'modifiers' | 'publish';

const FAMILIES = ['malware', 'garbage', 'daemons', 'threads', 'bots', 'firewall', 'glitch', 'cryptid', 'admin'];
const TIERS = ['trash', 'normal', 'elite', 'miniboss'];
const RARITIES = ['common', 'uncommon', 'rare', 'epic', 'mythic'];
const CATS = ['weapon', 'area', 'mobility', 'defense', 'element', 'economy', 'summon', 'control', 'cursed', 'ultimate'];
const HEADS = ['hex', 'dot', 'ring', 'poly'];
const TORSOS = ['taper', 'block', 'thin'];
const CORES = ['ring', 'dot', 'broken'];
const NETS = ['none', 'seed', 'pass'];
const WINS = ['extract', 'survive', 'score', 'boss', 'records'];
const NODE_KINDS = ['battle', 'elite', 'boss', 'silent'];
const SILENTS = ['record', 'choose', 'rest'];
const BEHAVIOR_IDS = BEHAVIORS.map((b) => b.id);

const ENEMY_TABS = [
  'Основное', 'Спрайт', 'Форма', 'Хитбокс', 'Поведение',
  'Баланс', 'Характеристики', 'Кодекс', 'Публикация',
];

const HERO_TABS = ['Основное', 'Риг', 'Спрайт', 'Баланс', 'Публикация'];

const FALLBACK: PaletteDef = { id: 'ash', main: '#9AA7B8', accent: '#E6EDF3', dark: '#1B2233' };
const LANE_LIST = ['A', 'B', 'C', 'X'] as const;
const SEASON_DEF = seasonS01 as unknown as SeasonDef;

function paletteOf(id: string): PaletteDef {
  return PALETTES.find((p) => p.id === id) ?? FALLBACK;
}

function injectStyle(): void {
  if (document.getElementById('admStyle')) return;
  const st = document.createElement('style');
  st.id = 'admStyle';
  st.textContent = `
  .adminHost { color:var(--text-primary,#E6EDF3); font-family: ui-monospace, monospace; font-size:13px; }
  .admBar { position:sticky; top:0; display:flex; gap:8px; align-items:center; padding:10px 12px;
    background:var(--bg-base,#0B0E14); border-bottom:1px solid var(--stroke-soft,#1B2233); z-index:3; flex-wrap:wrap; }
  .admBar .grow { flex:1; min-width:120px; }
  .admBtn { min-height:40px; padding:0 12px; border-radius:6px; border:1px solid var(--stroke-base,#2A3446);
    background:var(--bg-panel,#121826); color:var(--text-primary,#E6EDF3); font-size:13px; font-family:inherit; }
  .admBtn.primary { border-color:rgba(57,255,136,.5); background:rgba(57,255,136,.1); }
  .admBtn.bad { border-color:rgba(255,46,136,.5); background:rgba(255,46,136,.1); }
  .admBtn[disabled] { opacity:.4; }
  .admTabs { display:flex; gap:6px; padding:8px 12px; border-bottom:1px solid var(--stroke-soft,#1B2233); overflow-x:auto; }
  .admTab { padding:8px 12px; border-radius:6px; border:1px solid var(--stroke-base,#2A3446); background:transparent;
    color:var(--text-primary,#E6EDF3); white-space:nowrap; font-family:inherit; font-size:12px; }
  .admTab.on { border-color:rgba(57,255,136,.5); background:rgba(57,255,136,.1); }
  .admBody { padding:12px; display:grid; gap:12px; }
  .admGrid { display:grid; grid-template-columns:repeat(auto-fill,minmax(150px,1fr)); gap:8px; }
  .admEnt { text-align:left; padding:10px; border-radius:6px; border:1px solid var(--stroke-base,#2A3446);
    background:var(--bg-panel,#121826); color:var(--text-primary,#E6EDF3); display:grid; gap:4px; font-family:inherit; }
  .admEnt .id { font-size:10px; opacity:.5; }
  .admEnt .meta { font-size:10px; opacity:.65; }
  .admOverlay { position:fixed; inset:0; z-index:30; background:rgba(11,14,20,.98); overflow:auto; }
  .admModalBar { position:sticky; top:0; display:flex; gap:8px; align-items:center; padding:10px 12px;
    background:var(--bg-base,#0B0E14); border-bottom:1px solid var(--stroke-soft,#1B2233); z-index:2; }
  .admRow { display:grid; grid-template-columns:120px 1fr; gap:8px; align-items:center; }
  .admLabel { font-size:11px; opacity:.6; }
  .admInput { width:100%; min-height:36px; padding:6px 8px; border-radius:6px; border:1px solid var(--stroke-base,#2A3446);
    background:var(--bg-field,#0F1420); color:var(--text-primary,#E6EDF3); font-family:inherit; font-size:13px; }
  .admSection { margin-top:10px; font-size:11px; letter-spacing:.16em; opacity:.5; text-transform:uppercase; }
  .admNote { font-size:11px; opacity:.55; line-height:1.5; }
  .admRange { display:flex; gap:8px; align-items:center; }
  .admRangeOut { min-width:36px; text-align:right; font-size:12px; opacity:.7; }
  .admPreview { display:block; margin:8px 0; background:var(--bg-field,#0F1420); border:1px solid var(--stroke-soft,#1B2233); border-radius:8px; }
  .admReportHead { display:flex; gap:12px; align-items:center; margin-bottom:8px; }
  .admVerdict { font-size:12px; letter-spacing:.12em; padding:4px 8px; border-radius:4px; }
  .admVerdict.ok { background:rgba(57,255,136,.14); color:#39FF88; }
  .admVerdict.bad { background:rgba(255,46,136,.14); color:#FF2E88; }
  .admVer { font-size:11px; opacity:.6; }
  .admGates { display:flex; flex-wrap:wrap; gap:6px; margin-bottom:8px; }
  .admGate { font-size:10px; padding:3px 6px; border-radius:4px; border:1px solid var(--stroke-base,#2A3446); opacity:.8; }
  .admGate.fail { border-color:rgba(255,46,136,.6); color:#FF2E88; }
  .admCheck { padding:8px; border-radius:6px; border:1px solid var(--stroke-soft,#1B2233); margin-bottom:6px;
    background:var(--bg-field,#0F1420); }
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
  .admTable td, .admTable th { border:1px solid var(--stroke-soft,#1B2233); padding:4px 6px; text-align:center; }
  .admTable th { opacity:.6; font-weight:400; }
  .admSpriteOk { color:#39FF88; } .admSpriteBad { color:#FF2E88; }
  .admCard { border:1px solid var(--stroke-soft,#1B2233); border-radius:8px; padding:10px;
    background:var(--bg-field,#0F1420); margin-bottom:8px; }
  .admCardHead { display:flex; gap:8px; align-items:center; margin-bottom:6px; }
  .admCardHead .grow { flex:1; font-size:12px; }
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
  let treeBranch = TREE.template.branches[0]?.id ?? 'strike';
  let treeTier = 1;
  let campChapter = 1;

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
      ['modes', 'Режимы'],
      ['campaign', 'Контур'],
      ['tree', 'Тракт'],
      ['achievements', 'Заслуги'],
      ['statuses', 'Статусы'],
      ['wheel', 'Колесо'],
      ['shop', 'Оборот'],
      ['artifacts', 'Артефакты'],
      ['lottery', 'Банкнота'],
      ['season', 'Сезон'],
      ['theme', 'Облик'],
      ['locale', 'Язык'],
      ['analytics', 'Метрики'],
      ['matrix', 'Матрица'],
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
    else if (tab === 'modes') body.appendChild(renderModes());
    else if (tab === 'campaign') body.appendChild(renderCampaign());
    else if (tab === 'tree') body.appendChild(renderTree());
    else if (tab === 'achievements') body.appendChild(renderAchievements());
    else if (tab === 'statuses') body.appendChild(renderStatuses());
    else if (tab === 'wheel') body.appendChild(renderWheel());
    else if (tab === 'shop') body.appendChild(renderShopTab());
    else if (tab === 'artifacts') body.appendChild(renderArtifacts());
    else if (tab === 'lottery') body.appendChild(renderLottery());
    else if (tab === 'season') body.appendChild(renderSeasonTab(SEASON_DEF));
    else if (tab === 'theme') body.appendChild(renderThemeTab());
    else if (tab === 'locale') body.appendChild(renderLocaleTab());
    else if (tab === 'analytics') body.appendChild(renderAnalyticsTab());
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
    filt.appendChild(note(`сущностей ${merged.length} · боссов ${BOSSES.length} · атак ${ATTACKS.length}`));
    wrap.appendChild(filt);

    const grid = el('div', 'admGrid');
    for (const e of merged) {
      if (filterFamily !== 'all' && e.family !== filterFamily) continue;
      const b = el('button', 'admEnt');
      b.appendChild(el('div', '', e.name));
      b.appendChild(el('div', 'id', e.id));
      b.appendChild(
        el(
          'div',
          'meta',
          `${e.family} · ${e.tier} · ${draft.pack.spriteMode[e.id] === 'uploaded' ? 'спрайт' : 'контур'}`
        )
      );
      b.addEventListener('click', () => openEnemy(e.id));
      grid.appendChild(b);
    }
    wrap.appendChild(grid);

    const addBtn = el('button', 'admBtn', '+ новая сущность');
    addBtn.addEventListener('click', () => {
      const id = `new_${Math.random().toString(36).slice(2, 8)}`;
      draft.addEnemy({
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
      });
      render();
      openEnemy(id);
    });
    wrap.appendChild(addBtn);
    return wrap;
  }

  function renderHeroes(): HTMLElement {
    const wrap = el('div');
    const merged = draft.merged().heroes;
    wrap.appendChild(note(`носителей ${merged.length} · палитр ${PALETTES.length}`));
    const grid = el('div', 'admGrid');
    for (const hh of merged) {
      const b = el('button', 'admEnt');
      b.appendChild(el('div', '', hh.name));
      b.appendChild(el('div', 'id', hh.id));
      b.appendChild(
        el(
          'div',
          'meta',
          `${hh.archetype} · ${hh.rarity} · ${draft.pack.spriteMode[hh.id] === 'uploaded' ? 'спрайт' : 'риг'}`
        )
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
      b.appendChild(el('div', 'meta', `${c.cat} · ${c.rarity} · вес ${c.weight}${c.default ? ' · старт' : ''}`));
      b.addEventListener('click', () => openCard(c.id));
      grid.appendChild(b);
    }
    wrap.appendChild(grid);
    return wrap;
  }

  function renderModes(): HTMLElement {
    const wrap = el('div');
    const merged = draft.merged().modes;
    wrap.appendChild(
      note(
        `режимов ${merged.length} · база ${BASE_MODES.length} · сетевых ${merged.filter((m) => m.net === 'seed').length}`
      )
    );

    for (const m of merged) {
      const card = el('div', 'admCard');
      const head = el('div', 'admCardHead');
      head.appendChild(el('div', 'grow', `${m.name} · ${m.id}`));
      card.appendChild(head);

      card.appendChild(row('Название', txtInput(m.name, (v) => draft.patchMode(m.id, { name: v }))));
      card.appendChild(row('Длительность', numInput(m.durationSec, 20, 900, 10, (v) => draft.patchMode(m.id, { durationSec: v }))));
      card.appendChild(row('Победа на', numInput(m.winSec, 10, 900, 10, (v) => draft.patchMode(m.id, { winSec: v }))));
      card.appendChild(row('Одновременно', numInput(m.maxConcurrent, 10, 200, 5, (v) => draft.patchMode(m.id, { maxConcurrent: v }))));
      card.appendChild(row('Множитель', numInput(m.modeMult, 0.5, 3, 0.05, (v) => draft.patchMode(m.id, { modeMult: v }))));
      card.appendChild(row('Мутатор', numInput(m.mutatorChance, 0, 1, 0.05, (v) => draft.patchMode(m.id, { mutatorChance: v }))));
      card.appendChild(row('Сеть', selInput(m.net ?? 'none', NETS, (v) => draft.patchMode(m.id, { net: v as ModeDef['net'] }))));
      card.appendChild(
        row(
          'Условие',
          selInput(m.win?.type ?? 'survive', WINS, (v) =>
            draft.patchMode(m.id, {
              win: { type: v as NonNullable<ModeDef['win']>['type'], value: m.win?.value },
            })
          )
        )
      );
      card.appendChild(
        row('Контур', numInput(m.unlock?.chapter ?? 1, 1, 12, 1, (v) => draft.patchMode(m.id, { unlock: { chapter: v } })))
      );
      card.appendChild(
        row(
          'Биты',
          numInput(m.rewards?.repeat?.bits ?? 0, 0, 2000, 5, (v) =>
            draft.patchMode(m.id, {
              rewards: { first: m.rewards?.first, repeat: { ...(m.rewards?.repeat ?? {}), bits: v } },
            })
          )
        )
      );
      card.appendChild(
        row(
          'Импульсы',
          numInput(m.rewards?.repeat?.impulse ?? 0, 0, 300, 1, (v) =>
            draft.patchMode(m.id, {
              rewards: { first: m.rewards?.first, repeat: { ...(m.rewards?.repeat ?? {}), impulse: v } },
            })
          )
        )
      );
      card.appendChild(row('Пул', tagsInput(m.enemyPool, (v) => draft.patchMode(m.id, { enemyPool: v }))));

      wrap.appendChild(card);
    }
    return wrap;
  }

  function renderCampaign(): HTMLElement {
    const wrap = el('div');
    const data = draft.campaign();
    wrap.appendChild(note(`глав ${data.chapters.length} · финалов ${data.endings.length}`));

    const chSel = el('div', 'admBar');
    chSel.style.position = 'static';
    chSel.appendChild(
      selInput(String(campChapter), data.chapters.map((c) => String(c.index)), (v) => {
        campChapter = Number(v);
        render();
      })
    );
    wrap.appendChild(chSel);

    const ch = data.chapters.find((c) => c.index === campChapter);
    if (!ch) return wrap;

    const head = el('div', 'admCard');
    head.appendChild(row('Имя главы', txtInput(ch.name, (v) => draft.patchChapter(ch.index, { name: v }))));
    head.appendChild(row('Открывает', txtInput(ch.unlockMode ?? '', (v) => draft.patchChapter(ch.index, { unlockMode: v }))));
    wrap.appendChild(head);

    for (const n of ch.nodes) {
      const card = el('div', 'admCard');
      const h = el('div', 'admCardHead');
      h.appendChild(el('div', 'grow', `${n.id} · ${n.kind}`));
      const del = el('button', 'admBtn bad', 'Убрать');
      del.addEventListener('click', () => {
        draft.removeNode(ch.index, n.id);
        render();
      });
      h.appendChild(del);
      card.appendChild(h);

      card.appendChild(row('Заголовок', txtInput(n.title, (v) => draft.patchNode(ch.index, n.id, { title: v }))));
      card.appendChild(row('Строка', txtInput(n.line, (v) => draft.patchNode(ch.index, n.id, { line: v }))));
      card.appendChild(
        row('Вид', selInput(n.kind, NODE_KINDS, (v) => draft.patchNode(ch.index, n.id, { kind: v as CampaignNode['kind'] })))
      );
      card.appendChild(row('Режим', txtInput(n.mode ?? '', (v) => draft.patchNode(ch.index, n.id, { mode: v }))));
      card.appendChild(row('Босс', txtInput(n.boss ?? '', (v) => draft.patchNode(ch.index, n.id, { boss: v }))));
      card.appendChild(
        row(
          'Тихий',
          selInput(n.silent ?? 'record', SILENTS, (v) =>
            draft.patchNode(ch.index, n.id, { silent: v as CampaignNode['silent'] })
          )
        )
      );
      card.appendChild(row('Цель', numInput(n.target ?? 0, 0, 5000, 10, (v) => draft.patchNode(ch.index, n.id, { target: v }))));
      card.appendChild(
        row(
          'Биты',
          numInput(n.reward?.bits ?? 0, 0, 5000, 10, (v) =>
            draft.patchNode(ch.index, n.id, { reward: { ...(n.reward ?? {}), bits: v } })
          )
        )
      );
      card.appendChild(
        row(
          'Импульсы',
          numInput(n.reward?.impulse ?? 0, 0, 500, 1, (v) =>
            draft.patchNode(ch.index, n.id, { reward: { ...(n.reward ?? {}), impulse: v } })
          )
        )
      );
      card.appendChild(
        row(
          'Карта',
          txtInput(n.reward?.card ?? '', (v) =>
            draft.patchNode(ch.index, n.id, { reward: { ...(n.reward ?? {}), card: v || undefined } })
          )
        )
      );
      card.appendChild(
        row(
          'Носитель',
          txtInput(n.reward?.hero ?? '', (v) =>
            draft.patchNode(ch.index, n.id, { reward: { ...(n.reward ?? {}), hero: v || undefined } })
          )
        )
      );

      wrap.appendChild(card);
    }

    const addNode = el('button', 'admBtn', '+ узел в главу');
    addNode.addEventListener('click', () => {
      draft.addNode(ch.index);
      render();
    });
    wrap.appendChild(addNode);
    return wrap;
  }

  function renderTree(): HTMLElement {
    const wrap = el('div');
    wrap.appendChild(note(`всего узлов ${TREE.nodes.size} · цена считается по шаблону`));

    const sel = el('div', 'admBar');
    sel.style.position = 'static';
    sel.appendChild(
      selInput(treeBranch, TREE.template.branches.map((b) => b.id), (v) => {
        treeBranch = v;
        render();
      })
    );
    sel.appendChild(
      selInput(String(treeTier), Array.from({ length: 10 }, (_, i) => String(i + 1)), (v) => {
        treeTier = Number(v);
        render();
      })
    );
    wrap.appendChild(sel);

    const list = (TREE.byBranch.get(treeBranch) ?? []).filter((n) => n.tier === treeTier);
    for (const lane of LANE_LIST) {
      const laneNodes = list.filter((n) => n.lane === lane).sort((a, b) => a.pos - b.pos);
      if (laneNodes.length === 0) continue;
      wrap.appendChild(label(`дорожка ${lane}`));
      for (const n of laneNodes) {
        const card = el('div', 'admCard');
        card.appendChild(note(`${n.id} · ${n.type} · ${n.cost} импульсов`));
        card.appendChild(
          row(
            'Имя',
            txtInput(n.name, (v) => {
              const node = TREE.nodes.get(n.id);
              if (node) node.name = v;
            })
          )
        );
        card.appendChild(
          row(
            'Описание',
            txtInput(n.desc, (v) => {
              const node = TREE.nodes.get(n.id);
              if (node) node.desc = v;
            })
          )
        );
        card.appendChild(note(n.cardId ? `карта: ${n.cardId}` : n.heroId ? `носитель: ${n.heroId}` : 'без выдачи'));
        wrap.appendChild(card);
      }
    }

    wrap.appendChild(note('структура генерируется из шаблона: правки узла живут до перезагрузки'));
    return wrap;
  }

  function renderAchievements(): HTMLElement {
    const wrap = el('div');
    wrap.appendChild(label('Заслуги'));
    wrap.appendChild(note(`всего ${ACH.list.length} · цепочки по 25 · скрытые отдельно`));

    const chains = [
      'depth', 'hunt', 'build', 'nohit', 'speed', 'social',
      'collection', 'economy', 'season', 'clan', 'mastery',
    ];
    for (const chain of chains) {
      const list = ACH.byChain.get(chain) ?? [];
      if (list.length === 0) continue;
      wrap.appendChild(label(`цепочка ${chain} · ${list.length}`));
      for (const a of list.slice(0, 25)) {
        const card = el('div', 'admCard');
        card.appendChild(note(`${a.id} · ${a.stat}`));
        card.appendChild(row('Имя', txtInput(a.name, (v) => draft.patchAch(a.id, { name: v }))));
        card.appendChild(row('Порог', numInput(a.gte, 1, 10000000, 1, (v) => draft.patchAch(a.id, { gte: v }))));
        wrap.appendChild(card);
      }
    }

    wrap.appendChild(label('скрытые'));
    for (const a of ACH.list.filter((x) => x.hidden)) {
      const card = el('div', 'admCard');
      card.appendChild(note(`${a.id} · ${a.stat}`));
      card.appendChild(row('Имя', txtInput(a.name, (v) => draft.patchAch(a.id, { name: v }))));
      card.appendChild(row('Порог', numInput(a.gte, 1, 10000000, 1, (v) => draft.patchAch(a.id, { gte: v }))));
      wrap.appendChild(card);
    }
    return wrap;
  }

  function renderStatuses(): HTMLElement {
    const wrap = el('div');
    wrap.appendChild(label('Статусы'));
    wrap.appendChild(note(`всего ${STATUSES.length} · 10 рангов`));

    for (let rank = 1; rank <= 10; rank++) {
      const list = STATUSES.filter((s) => s.rank === rank);
      wrap.appendChild(label(`ранг ${rank} · ${list.length}`));
      for (const s of list.slice(0, 12)) {
        const card = el('div', 'admCard');
        card.appendChild(note(`${s.id} · ${s.stat} · ${s.frame}`));
        card.appendChild(row('Имя', txtInput(s.name, (v) => draft.patchStatus(s.id, { name: v }))));
        card.appendChild(row('Порог', numInput(s.gte, 1, 10000000, 1, (v) => draft.patchStatus(s.id, { gte: v }))));
        wrap.appendChild(card);
      }
    }
    return wrap;
  }

  function renderWheel(): HTMLElement {
    const wrap = el('div');
    const wheel = draft.wheel();
    wrap.appendChild(label('Колесо'));
    wrap.appendChild(
      note(
        `лимит ${wheel.dailyCap} · свободных ${wheel.freeSpins} · за рекламу ${wheel.adSpins} · гарантия ${wheel.pityAfter}`
      )
    );

    const cap = el('div', 'admCard');
    cap.appendChild(row('Лимит в сутки', numInput(wheel.dailyCap, 1, 50, 1, (v) => draft.setWheel({ ...wheel, dailyCap: v }))));
    cap.appendChild(row('Свободных', numInput(wheel.freeSpins, 0, 50, 1, (v) => draft.setWheel({ ...wheel, freeSpins: v }))));
    cap.appendChild(row('За рекламу', numInput(wheel.adSpins, 0, 50, 1, (v) => draft.setWheel({ ...wheel, adSpins: v }))));
    cap.appendChild(
      row('Гарантия через', numInput(wheel.pityAfter, 1, 500, 1, (v) => draft.setWheel({ ...wheel, pityAfter: v })))
    );
    wrap.appendChild(cap);

    wrap.appendChild(label('слоты'));
    for (const s of wheel.slots) {
      const card = el('div', 'admCard');
      card.appendChild(note(`${s.id} · ${s.type} · evBits ${s.evBits}`));
      card.appendChild(
        row(
          'Вес',
          numInput(s.weight, 0, 10000, 1, (v) => {
            const next = wheel.slots.map((x) => (x.id === s.id ? { ...x, weight: v } : x));
            draft.setWheel({ ...wheel, slots: next });
          })
        )
      );
      card.appendChild(
        row(
          'Сумма',
          numInput(s.amount, 0, 10000, 1, (v) => {
            const next = wheel.slots.map((x) => (x.id === s.id ? { ...x, amount: v } : x));
            draft.setWheel({ ...wheel, slots: next });
          })
        )
      );
      card.appendChild(
        row(
          'evBits',
          numInput(s.evBits, 0, 5000, 1, (v) => {
            const next = wheel.slots.map((x) => (x.id === s.id ? { ...x, evBits: v } : x));
            draft.setWheel({ ...wheel, slots: next });
          })
        )
      );
      wrap.appendChild(card);
    }
    return wrap;
  }

  function renderShopTab(): HTMLElement {
    const wrap = el('div');
    const shop = draft.shop();
    wrap.appendChild(label('Оборот'));
    wrap.appendChild(note(`позиций ${shop.entries.length} · скидка дня ${Math.round(shop.dailyDiscount * 100)}%`));

    for (const e of shop.entries) {
      const card = el('div', 'admCard');
      card.appendChild(note(`${e.id} · ${e.section} · ${e.itemId}`));
      card.appendChild(
        row(
          'Биты',
          numInput(e.priceBits, 0, 100000, 10, (v) => {
            const next = shop.entries.map((x) => (x.id === e.id ? { ...x, priceBits: v } : x));
            draft.setShop({ ...shop, entries: next });
          })
        )
      );
      card.appendChild(
        row(
          'Ключи',
          numInput(e.priceKeys, 0, 200, 1, (v) => {
            const next = shop.entries.map((x) => (x.id === e.id ? { ...x, priceKeys: v } : x));
            draft.setShop({ ...shop, entries: next });
          })
        )
      );
      card.appendChild(
        row(
          'Лимит',
          numInput(e.limitPerDay, 0, 50, 1, (v) => {
            const next = shop.entries.map((x) => (x.id === e.id ? { ...x, limitPerDay: v } : x));
            draft.setShop({ ...shop, entries: next });
          })
        )
      );
      card.appendChild(
        row(
          'Ротация',
          numInput(e.rotateEveryDays, 0, 90, 1, (v) => {
            const next = shop.entries.map((x) => (x.id === e.id ? { ...x, rotateEveryDays: v } : x));
            draft.setShop({ ...shop, entries: next });
          })
        )
      );
      wrap.appendChild(card);
    }

    wrap.appendChild(label('Допуск'));
    for (const t of draft.vip().tiers) {
      wrap.appendChild(note(`${t.id} · ${t.hours} ч · ${t.priceKeys} ключей · ${t.perks.join(', ')}`));
    }
    return wrap;
  }

  function renderArtifacts(): HTMLElement {
    const wrap = el('div');
    const list = draft.artifacts();
    wrap.appendChild(label('Артефакты'));
    wrap.appendChild(note(`всего ${list.length} · падают только с надзирателей`));

    const byTier = new Map<string, number>();
    for (const a of list) byTier.set(a.tier, (byTier.get(a.tier) ?? 0) + 1);
    wrap.appendChild(note([...byTier.entries()].map(([k, v]) => `${k}: ${v}`).join(' · ')));

    for (const a of list.slice(0, 60)) {
      const card = el('div', 'admCard');
      card.appendChild(note(`${a.id} · ${a.tier} · тираж ${a.maxSupply ?? '∞'} · роллов ${a.rolls}`));
      card.appendChild(row('Имя', txtInput(a.name, (v) => draft.patchArtifact(a.id, { name: v }))));
      card.appendChild(row('Вес', numInput(a.dropWeight, 0, 500, 1, (v) => draft.patchArtifact(a.id, { dropWeight: v }))));
      wrap.appendChild(card);
    }

    wrap.appendChild(note('показаны первые 60: вес влияет на дроп у всех надзирателей'));
    return wrap;
  }

  function renderLottery(): HTMLElement {
    const wrap = el('div');
    const lot = draft.lottery();
    wrap.appendChild(label('Банкнота'));
    wrap.appendChild(
      note(
        `номер ${lot.minNumber}…${lot.maxNumber} · ${lot.adsPerTicket} рекламы · ${lot.runsPerTicket} срезов · фонд ${lot.poolBits}`
      )
    );

    const card = el('div', 'admCard');
    card.appendChild(row('Фонд', numInput(lot.poolBits, 0, 100000000, 10000, (v) => draft.setLottery({ ...lot, poolBits: v }))));
    card.appendChild(row('Доля 5', numInput(lot.splitFive, 0, 1, 0.01, (v) => draft.setLottery({ ...lot, splitFive: v }))));
    card.appendChild(row('Доля 4', numInput(lot.splitFour, 0, 1, 0.01, (v) => draft.setLottery({ ...lot, splitFour: v }))));
    card.appendChild(row('Доля 3', numInput(lot.splitThree, 0, 1, 0.01, (v) => draft.setLottery({ ...lot, splitThree: v }))));
    card.appendChild(row('В сутки', numInput(lot.dailyCap, 0, 50, 1, (v) => draft.setLottery({ ...lot, dailyCap: v }))));
    card.appendChild(row('В неделю', numInput(lot.weeklyCap, 0, 100, 1, (v) => draft.setLottery({ ...lot, weeklyCap: v }))));
    wrap.appendChild(card);

    wrap.appendChild(note('приз только внутренний: реальные деньги не участвуют'));
    return wrap;
  }

  function renderMatrix(): HTMLElement {
    const wrap = el('div');
    wrap.appendChild(label('Матрица стихий'));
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
        if (a === b) td.textContent = '—';
        else {
          const inp = numInput(draft.pack.matrix.vs[a]?.[b] ?? 1, 0.5, 2, 0.05, (v) => draft.setMatrixValue(a, b, v));
          inp.style.minHeight = '28px';
          inp.style.fontSize = '11px';
          td.appendChild(inp);
        }
        tr.appendChild(td);
      }
      table.appendChild(tr);
    }
    wrap.appendChild(table);
    wrap.appendChild(note('1.00 — нейтрально. Предел 0.50…2.00, средний по строке не выше 1.20.'));
    return wrap;
  }

  function renderModifiers(): HTMLElement {
    const wrap = el('div');
    wrap.appendChild(label('Модификаторы характеристик'));

    draft.pack.modifiers.forEach((rule, idx) => {
      const box = el('div', 'admCheck');
      box.appendChild(
        row(
          'Правило',
          txtInput(rule.id, (v) => {
            draft.pack.modifiers[idx]!.id = v;
          })
        )
      );
      box.appendChild(
        row(
          'Заметка',
          txtInput(rule.note ?? '', (v) => {
            draft.pack.modifiers[idx]!.note = v;
          })
        )
      );

      const whenTa = el('textarea', 'admInput');
      whenTa.rows = 3;
      whenTa.value = JSON.stringify(rule.when, null, 2);
      whenTa.addEventListener('change', () => {
        try {
          draft.pack.modifiers[idx]!.when = JSON.parse(whenTa.value) as Record<string, number | string>;
          whenTa.style.borderColor = 'var(--stroke-base,#2A3446)';
        } catch {
          whenTa.style.borderColor = 'var(--accent-bad,#FF2E88)';
        }
      });
      box.appendChild(row('Условия', whenTa));

      const applyTa = el('textarea', 'admInput');
      applyTa.rows = 4;
      applyTa.value = JSON.stringify(rule.apply, null, 2);
      applyTa.addEventListener('change', () => {
        try {
          draft.pack.modifiers[idx]!.apply = JSON.parse(applyTa.value) as typeof rule.apply;
          applyTa.style.borderColor = 'var(--stroke-base,#2A3446)';
        } catch {
          applyTa.style.borderColor = 'var(--accent-bad,#FF2E88)';
        }
      });
      box.appendChild(row('Действия', applyTa));

      const del = el('button', 'admBtn bad', 'Убрать правило');
      del.addEventListener('click', () => {
        draft.pack.modifiers.splice(idx, 1);
        render();
      });
      box.appendChild(del);
      wrap.appendChild(box);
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
    wrap.appendChild(add);
    return wrap;
  }

  function renderPublish(): HTMLElement {
    const wrap = el('div');
    wrap.appendChild(label('Публикация'));
    const merged = draft.merged();
    wrap.appendChild(
      note(
        `версия v${draft.pack.version} → черновик v${draft.pack.version + 1} · ` +
          `сущностей ${merged.enemies.length} · носителей ${merged.heroes.length} · ` +
          `карт ${merged.cards.length} · режимов ${merged.modes.length} · артефактов ${ARTIFACTS.length}`
      )
    );

    const btn = el('button', 'admBtn primary', 'Проверить и принять');
    btn.addEventListener('click', () => {
      const res = draft.publish();
      report = res.report;
      render();
    });
    wrap.appendChild(btn);

    if (report) {
      const box = el('div');
      box.innerHTML = renderReportHtml(report);
      wrap.appendChild(box);
    } else {
      wrap.appendChild(note('Нажми «Проверить», чтобы увидеть отчёт до применения.'));
    }

    wrap.appendChild(
      note(`заслуг ${ACH.list.length} · статусов ${STATUSES.length} · боссов ${BOSSES.length} · режимов ${MODES.length}`)
    );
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
    body.appendChild(
      row('Редкость', selInput(card.rarity, RARITIES, (v) => draft.patchCard(id, { rarity: v as typeof card.rarity })))
    );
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
        ta.style.borderColor = 'var(--stroke-base,#2A3446)';
      } catch {
        ta.style.borderColor = 'var(--accent-bad,#FF2E88)';
      }
    });
    body.appendChild(ta);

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

    function redraw(): void {
      body.innerHTML = '';
      const fresh = draft.merged().enemies.find((e) => e.id === id) ?? def;
      if (!fresh) return;
      if (activeTab === 0) body.appendChild(tabBasic(fresh));
      else if (activeTab === 1) body.appendChild(spriteBlock(fresh.id, previewFor(fresh), fresh.color));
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
        redraw();
      });
      tabs.appendChild(b);
    });

    ov.appendChild(tabs);
    ov.appendChild(body);
    redraw();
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

    function redraw(): void {
      body.innerHTML = '';
      const fresh = draft.merged().heroes.find((x) => x.id === id) ?? def;
      if (!fresh) return;
      if (activeTab === 0) body.appendChild(heroBasic(fresh));
      else if (activeTab === 1) body.appendChild(heroRig(fresh));
      else if (activeTab === 2) body.appendChild(spriteBlock(fresh.id, heroPreview(fresh), paletteOf(fresh.rig.palette).main));
      else if (activeTab === 3) body.appendChild(heroBalance(fresh));
      else body.appendChild(heroPublish(fresh));
    }

    HERO_TABS.forEach((name, i) => {
      const b = el('button', `admTab ${i === activeTab ? 'on' : ''}`, name);
      b.addEventListener('click', () => {
        activeTab = i;
        tabs.querySelectorAll('.admTab').forEach((n, k) => n.classList.toggle('on', k === i));
        redraw();
      });
      tabs.appendChild(b);
    });

    ov.appendChild(tabs);
    ov.appendChild(body);
    redraw();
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
      if ((draft.pack.spriteMode[e.id] ?? 'procedural') === 'uploaded' && url) {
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
      if ((draft.pack.spriteMode[hh.id] ?? 'procedural') === 'uploaded' && url) {
        const img = getSprite(url);
        if (img) {
          g.drawImage(img, 0, 0, canvas.width, canvas.height);
          return;
        }
      }

      drawRig(g, hh.rig, paletteOf(hh.rig.palette), {
        x: canvas.width / 2,
        y: canvas.height / 2 + 10,
        scale: 3.2,
        tMs: 0,
        moving: false,
        alpha: 1,
        flash: 0,
      });
    };
  }

  function spriteBlock(
    id: string,
    preview: (canvas: HTMLCanvasElement) => void,
    color: string
  ): HTMLElement {
    const w = el('div');
    w.appendChild(label('Спрайт'));
    w.appendChild(
      note(`режим: ${(draft.pack.spriteMode[id] ?? 'procedural') === 'uploaded' ? 'спрайт' : 'контур / риг'}`)
    );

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
            checksBox.appendChild(note('загрузка отклонена'));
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
    w.appendChild(note(`цвет контура ${color} · 256×256, альфа, 80%, до 400 КБ`));
    return w;
  }

  function tabBasic(e: EnemyDef): HTMLElement {
    const w = el('div');
    w.appendChild(label('Основное'));
    w.appendChild(row('Имя', txtInput(e.name, (v) => draft.patchEnemy(e.id, { name: v }))));
    w.appendChild(
      row('Семейство', selInput(e.family, FAMILIES, (v) => draft.patchEnemy(e.id, { family: v as EnemyDef['family'] })))
    );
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
    w.appendChild(row('Дрожание', rangeInput(e.form.jitter, 0, 45, 1, (v) => upd({ jitter: v }))));
    w.appendChild(row('Шипы', rangeInput(e.form.spikes, 0, 12, 1, (v) => upd({ spikes: v }))));
    w.appendChild(row('Вращение', rangeInput(e.form.spin, 0, 2, 0.1, (v) => upd({ spin: v }))));
    return w;
  }

  function tabHitbox(e: EnemyDef): HTMLElement {
    const w = el('div');
    w.appendChild(label('Хитбокс'));
    w.appendChild(row('Радиус', numInput(e.radius, 4, 120, 1, (v) => draft.patchEnemy(e.id, { radius: v }))));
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
    for (const b of BEHAVIORS) {
      w.appendChild(
        note(
          `${b.id} · ×${b.speedMul} · дист ${b.keepDist}${b.shot ? ' · стрельба' : ''}${b.dash ? ' · рывок' : ''}${
            b.spawnOnDeath ? ' · делится' : ''
          }`
        )
      );
    }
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
    w.appendChild(note('Теги управляют матрицей стихий: element.fire, element.ice, terrain.ash.'));
    return w;
  }

  function tabCodex(id: string): HTMLElement {
    const w = el('div');
    w.appendChild(label('Кодекс'));
    const entry = CODEX_BY_ID.get(id);
    if (!entry) {
      w.appendChild(note('запись не найдена'));
      return w;
    }
    w.appendChild(
      note(`номер ${entry.number} · ${entry.kind} · открытие ${entry.unlock.type} = ${String(entry.unlock.value)}`)
    );
    w.appendChild(row('Строка 1', txtInput(entry.lines[0], (v) => draft.setCodexLine(id, 0, v))));
    w.appendChild(row('Строка 2', txtInput(entry.lines[1], (v) => draft.setCodexLine(id, 1, v))));
    return w;
  }

  function tabPublishEntity(e: EnemyDef): HTMLElement {
    const w = el('div');
    w.appendChild(label('Публикация'));
    w.appendChild(note(`сущность ${e.id} · версия ${draft.pack.version}`));
    const del = el('button', 'admBtn bad', 'Удалить сущность');
    del.addEventListener('click', () => {
      draft.removeEnemy(e.id);
      render();
    });
    w.appendChild(del);
    return w;
  }

  function heroBasic(hh: HeroDef): HTMLElement {
    const w = el('div');
    w.appendChild(label('Основное'));
    w.appendChild(note(`архетип ${hh.archetype} · индекс ${hh.index} · ${hh.rarity} · тег ${hh.tag}`));
    w.appendChild(row('Имя', txtInput(hh.name, (v) => draft.patchHero(hh.id, { name: v }))));
    w.appendChild(row('Лор 1', txtInput(hh.lore[0], (v) => draft.patchHero(hh.id, { lore: [v, hh.lore[1]] }))));
    w.appendChild(row('Лор 2', txtInput(hh.lore[1], (v) => draft.patchHero(hh.id, { lore: [hh.lore[0], v] }))));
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
      draft.patchHero(hh.id, { rig: { ...cur.rig, ...patch } });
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
    w.appendChild(note('бюджет всех носителей не должен отличаться больше чем на 18%'));
    return w;
  }

  function heroPublish(hh: HeroDef): HTMLElement {
    const w = el('div');
    w.appendChild(label('Публикация'));
    w.appendChild(note(`носитель ${hh.id} · версия ${draft.pack.version}`));
    w.appendChild(note(`всего носителей ${HEROES.length} · режимов ${MODES.length} · боссов ${BOSSES.length}`));
    return w;
  }

  void CARD_BY_ID;
  void BEHAVIOR_IDS;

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
