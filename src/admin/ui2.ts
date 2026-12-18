import { AdminDraft } from './draft';
import { renderReportHtml, type Report } from './report';
import { el, note, numInput, rangeInput, row, txtInput } from './fields';
import { WEAPONS, loadWeaponOverrides, saveWeaponOverrides, validateWeapons, type WeaponOverride } from '../sim/weapons';
import { AMP_TPL, loadAmpLevels, saveAmpLevels, validateAmps } from '../sim/amps';
import { BASE_LIGHT, loadLighting, saveLighting, lightLabel, lightRange } from '../render/stage';
import { validateLighting } from '../sim/lighting';
import { validateContent } from '../sim/content';
import { drawStage } from '../render/stage';
import { drawRig } from '../render/rig';
import { HEROES, PALETTES } from '../sim/content';
import type { LightParams, LightingSet } from '../sim/types';

type Tab = 'about' | 'weapons' | 'amps' | 'light' | 'content';

export function mountAdmin(host: HTMLElement, opts: { onClose: () => void }): { open(): void; close(): void } {
  injectStyle();

  let tab: Tab = 'about';
  let report: Report | null = null;
  let lightSet: LightingSet = loadLighting();
  let lightKey: 'profile' | 'battle' = 'profile';
  let raf = 0;

  function contentPlanReport(): Report {
    const draft = AdminDraft.load();
    return draft.validate();
  }

  function lightReport(): string[] {
    const errs: string[] = [];
    errs.push(...validateLighting(lightSet, lightRange, lightLabel));
    errs.push(...validateWeapons());
    errs.push(...validateAmps());
    return errs;
  }

  function persistLight(): void {
    saveLighting(lightSet);
  }

  function render(): void {
    host.innerHTML = '';

    const bar = el('div', 'admBar');
    bar.appendChild(el('div', 'grow', 'ОПИСЬ · админка v2'));

    const btnCheck = el('button', 'admBtn', 'Проверить');
    btnCheck.addEventListener('click', () => {
      report = contentPlanReport();
      render();
    });

    const btnApply = el('button', 'admBtn primary', 'Принять изменения');
    btnApply.addEventListener('click', () => {
      const res = AdminDraft.load().publish();
      report = res.report;
      persistLight();
      render();
    });

    const btnClose = el('button', 'admBtn bad', 'Закрыть');
    btnClose.addEventListener('click', () => {
      window.cancelAnimationFrame(raf);
      opts.onClose();
    });

    bar.appendChild(btnCheck);
    bar.appendChild(btnApply);
    bar.appendChild(btnClose);
    host.appendChild(bar);

    const tabs = el('div', 'admTabs');
    const defs: [Tab, string][] = [
      ['about', 'Обзор'],
      ['weapons', 'Оружие'],
      ['amps', 'Усилители'],
      ['light', 'Свет'],
      ['content', 'Контент'],
    ];
    for (const [id, name] of defs) {
      const b = el('button', `admTab ${tab === id ? 'on' : ''}`, name);
      b.addEventListener('click', () => {
        tab = id;
        render();
      });
      tabs.appendChild(b);
    }
    host.appendChild(tabs);

    const body = el('div', 'admBody');
    if (tab === 'about') body.appendChild(tabAbout());
    else if (tab === 'weapons') body.appendChild(tabWeapons());
    else if (tab === 'amps') body.appendChild(tabAmps());
    else if (tab === 'light') body.appendChild(tabLight());
    else body.appendChild(tabContent());
    host.appendChild(body);

    if (report) {
      const box = el('div', 'admCheck');
      box.innerHTML = renderReportHtml(report);
      host.appendChild(box);
    }
  }

  function tabAbout(): HTMLElement {
    const w = el('div');
    w.appendChild(note('всё, что можно менять без сборки, лежит в этих вкладках. принять изменения — кнопка сверху.'));
    const errs = lightReport();
    w.appendChild(note(errs.length === 0 ? 'проверка оружия, усиления и света: без замечаний' : `замечаний: ${errs.length}`));
    for (const e of errs.slice(0, 8)) w.appendChild(note(`· ${e}`));
    w.appendChild(note('вкладка «Контент» — это старый пайплайн сущностей, карт, режимов и контура.'));
    return w;
  }

  function tabWeapons(): HTMLElement {
    const w = el('div');
    const ov = loadWeaponOverrides();

    for (const base of WEAPONS) {
      const o: WeaponOverride = ov[base.id] ?? {};
      const card = el('div', 'admCheck');
      card.appendChild(note(`${base.id} · ${base.archetype} · ${base.rarity}`));
      card.appendChild(row('Имя', txtInput(o.name ?? base.name, (v) => {
        ov[base.id] = { ...(ov[base.id] ?? {}), name: v };
        saveWeaponOverrides(ov);
      })));
      card.appendChild(row('Урон ×', numInput(o.dmgMul ?? base.dmgMul, 0.2, 4, 0.05, (v) => {
        ov[base.id] = { ...(ov[base.id] ?? {}), dmgMul: v };
        saveWeaponOverrides(ov);
      })));
      card.appendChild(row('Частота ×', numInput(o.rateMul ?? base.rateMul, 0.2, 3, 0.05, (v) => {
        ov[base.id] = { ...(ov[base.id] ?? {}), rateMul: v };
        saveWeaponOverrides(ov);
      })));
      card.appendChild(row('Радиус ×', numInput(o.rangeMul ?? base.rangeMul, 0.5, 2, 0.05, (v) => {
        ov[base.id] = { ...(ov[base.id] ?? {}), rangeMul: v };
        saveWeaponOverrides(ov);
      })));
      card.appendChild(row('Целей', numInput(o.targets ?? base.targets, 1, 6, 1, (v) => {
        ov[base.id] = { ...(ov[base.id] ?? {}), targets: v };
        saveWeaponOverrides(ov);
      })));
      card.appendChild(row('Цепь', numInput(o.chain ?? base.chain, 0, 4, 1, (v) => {
        ov[base.id] = { ...(ov[base.id] ?? {}), chain: v };
        saveWeaponOverrides(ov);
      })));
      card.appendChild(row('Цвет', txtInput(o.anim?.color ?? base.anim.color, (v) => {
        ov[base.id] = { ...(ov[base.id] ?? {}), anim: { ...(ov[base.id]?.anim ?? {}), color: v } };
        saveWeaponOverrides(ov);
      })));
      card.appendChild(row('Взмах, мс', numInput(o.anim?.swingMs ?? base.anim.swingMs, 60, 900, 10, (v) => {
        ov[base.id] = { ...(ov[base.id] ?? {}), anim: { ...(ov[base.id]?.anim ?? {}), swingMs: v } };
        saveWeaponOverrides(ov);
      })));
      card.appendChild(row('Толщина', numInput(o.anim?.thickness ?? base.anim.thickness, 1, 10, 0.2, (v) => {
        ov[base.id] = { ...(ov[base.id] ?? {}), anim: { ...(ov[base.id]?.anim ?? {}), thickness: v } };
        saveWeaponOverrides(ov);
      })));
      w.appendChild(card);
    }

    w.appendChild(note('правки оружия применяются к следующему забегу. спрайт оружия пока не нужен: удар рисуется параметрами.'));
    return w;
  }

  function tabAmps(): HTMLElement {
    const w = el('div');
    const levels = loadAmpLevels();

    w.appendChild(note(`простой усилитель: ${AMP_TPL.simple.levels} уровней, шаг +${Math.round(
      AMP_TPL.simple.dmgStep * 100
    )}% урона`));
    w.appendChild(note(`особый усилитель: ${AMP_TPL.special.levels} уровней, шаг +${Math.round(
      AMP_TPL.special.dmgStep * 100
    )}% урона, на 3-м уровне +${AMP_TPL.special.chainStep} цель`));
    w.appendChild(note(`сундук: с элиты ${Math.round(AMP_TPL.chest.eliteChance * 100)}%, с босса ${Math.round(
      AMP_TPL.chest.bossChance * 100
    )}%`));

    for (const wp of WEAPONS) {
      const cur = levels[wp.id] ?? { simple: 0, special: 0 };
      const card = el('div', 'admCheck');
      card.appendChild(note(`${wp.name} · простой ${cur.simple}/${AMP_TPL.simple.levels} · особый ${cur.special}/${AMP_TPL.special.levels}`));
      card.appendChild(row('Простой', numInput(cur.simple, 0, AMP_TPL.simple.levels, 1, (v) => {
        levels[wp.id] = { simple: v, special: cur.special };
        saveAmpLevels(levels);
      })));
      card.appendChild(row('Особый', numInput(cur.special, 0, AMP_TPL.special.levels, 1, (v) => {
        levels[wp.id] = { simple: cur.simple, special: v };
        saveAmpLevels(levels);
      })));
      w.appendChild(card);
    }

    const reset = el('button', 'admBtn bad', 'Сбросить все усилители');
    reset.addEventListener('click', () => {
      saveAmpLevels({});
      render();
    });
    w.appendChild(reset);
    return w;
  }

  function tabLight(): HTMLElement {
    const w = el('div');

    const pick = el('div', 'admBar');
    pick.style.position = 'static';
    const p1 = el('button', `admBtn ${lightKey === 'profile' ? 'primary' : ''}`, 'профиль');
    p1.addEventListener('click', () => {
      lightKey = 'profile';
      render();
    });
    const p2 = el('button', `admBtn ${lightKey === 'battle' ? 'primary' : ''}`, 'бой');
    p2.addEventListener('click', () => {
      lightKey = 'battle';
      render();
    });
    pick.appendChild(p1);
    pick.appendChild(p2);
    w.appendChild(pick);

    const canvas = el('canvas', 'admPreview');
    canvas.width = 260;
    canvas.height = 260;
    canvas.style.width = '100%';
    canvas.style.maxWidth = '260px';
    canvas.style.height = 'auto';
    w.appendChild(canvas);

    const L: LightParams = lightSet[lightKey];

    function paint(): void {
      const g = canvas.getContext('2d');
      if (!g) return;
      const W = 260;
      const H = 260;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, W, H);
      const floorY = Math.round(H * L.floorY);
      const figureH = H * L.figureH;
      const hh = HEROES.find((h) => h.unlock.type === 'default') ?? HEROES[0]!;
      const pal = PALETTES.find((p) => p.id === hh.rig.palette) ?? PALETTES[0]!;
      drawStage(g, {
        w: W,
        h: H,
        light: L,
        floorY,
        figureH,
        nick: 'носитель',
        drawFigure: (ctx, cx, fy, scale) => {
          drawRig(ctx, hh.rig, pal, { x: cx, y: fy, scale, tMs: 0, moving: false, alpha: 1, flash: 0 });
        },
      });
    }

    paint();

    for (const key of Object.keys(L) as (keyof LightParams)[]) {
      const [lo, hi] = lightRange(key);
      w.appendChild(
        row(
          lightLabel(key),
          rangeInput(L[key], lo, hi, 0.01, (v) => {
            lightSet[lightKey] = { ...L, [key]: v };
            saveLighting(lightSet);
            paint();
          })
        )
      );
    }

    const reset = el('button', 'admBtn bad', 'Вернуть базовый свет');
    reset.addEventListener('click', () => {
      lightSet = {
        profile: { ...BASE_LIGHT.profile },
        battle: { ...BASE_LIGHT.battle },
      };
      saveLighting(lightSet);
      render();
    });
    w.appendChild(reset);

    w.appendChild(note('свет сохраняется сразу. профиль и бой настраиваются отдельно.'));
    return w;
  }

  function tabContent(): HTMLElement {
    const w = el('div');
    const errs = validateContent();
    w.appendChild(note(`проверка описи: ${errs.length === 0 ? 'без замечаний' : errs.length + ' замечаний'}`));
    for (const e of errs.slice(0, 12)) w.appendChild(note(`· ${e}`));

    const btn = el('button', 'admBtn primary', 'Проверить опись');
    btn.addEventListener('click', () => {
      report = contentPlanReport();
      render();
    });
    w.appendChild(btn);
    return w;
  }

  function loop(): void {
    raf = requestAnimationFrame(loop);
  }

  return {
    open(): void {
      lightSet = loadLighting();
      report = null;
      render();
      window.cancelAnimationFrame(raf);
      raf = requestAnimationFrame(loop);
    },
    close(): void {
      window.cancelAnimationFrame(raf);
      host.innerHTML = '';
    },
  };
}

function injectStyle(): void {
  if (document.getElementById('admStyle2')) return;
  const st = document.createElement('style');
  st.id = 'admStyle2';
  st.textContent = `
  .adminHost{color:var(--txt);font-family:var(--font-ui);font-size:13px}
  .admBar{position:sticky;top:0;display:flex;gap:8px;align-items:center;padding:10px 12px;
    background:var(--bg-0);border-bottom:1px solid var(--line-soft);z-index:3;flex-wrap:wrap}
  .admBar .grow{flex:1;min-width:120px;font-size:12px;letter-spacing:.06em}
  .admBtn{min-height:40px;padding:0 12px;border-radius:10px;border:1px solid var(--line);
    background:linear-gradient(180deg,var(--bg-3),var(--bg-2));color:var(--txt);
    font-family:inherit;font-size:12px}
  .admBtn.primary{border-color:rgba(70,240,144,.5);background:rgba(70,240,144,.12)}
  .admBtn.bad{border-color:rgba(255,77,126,.45);color:#FFD9E3}
  .admTabs{display:flex;gap:6px;padding:8px 12px;border-bottom:1px solid var(--line-soft);overflow-x:auto}
  .admTab{padding:8px 12px;border-radius:10px;border:1px solid var(--line);background:transparent;
    color:var(--txt);font-family:inherit;font-size:12px;white-space:nowrap}
  .admTab.on{border-color:rgba(70,240,144,.5);background:rgba(70,240,144,.1)}
  .admBody{padding:12px;display:grid;gap:10px}
  .admRow{display:grid;grid-template-columns:120px 1fr;gap:8px;align-items:center}
  .admLabel{font-size:11px;color:var(--txt-mute)}
  .admInput{width:100%;min-height:36px;padding:6px 8px;border-radius:8px;border:1px solid var(--line);
    background:var(--bg-2);color:var(--txt);font-family:inherit;font-size:13px}
  .admNote{font-size:11px;color:var(--txt-dim);line-height:1.5}
  .admRange{display:flex;gap:8px;align-items:center}
  .admRangeOut{min-width:40px;text-align:right;font-size:12px;color:var(--txt-mute)}
  .admCheck{padding:8px;border-radius:10px;border:1px solid var(--line-soft);
    margin-bottom:6px;background:var(--bg-2)}
  .admPreview{display:block;margin:8px 0;background:#070A10;border:1px solid var(--line-soft);
    border-radius:12px}
  .admReportHead{display:flex;gap:12px;align-items:center;margin-bottom:8px}
  .admVerdict{font-size:12px;letter-spacing:.12em;padding:4px 8px;border-radius:6px}
  .admVerdict.ok{background:rgba(70,240,144,.14);color:var(--ok)}
  .admVerdict.bad{background:rgba(255,77,126,.14);color:var(--bad)}
  .admGates{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px}
  .admGate{font-size:10px;padding:3px 6px;border-radius:6px;border:1px solid var(--line)}
  .admGate.fail{border-color:rgba(255,77,126,.6);color:var(--bad)}
  .admCode{font-size:10px;color:var(--txt-mute);letter-spacing:.1em}
  .admMsg{margin-top:3px}
  .admWhere{font-size:10px;color:var(--txt-mute);margin-top:3px}
  .admFix{font-size:11px;color:var(--ok);margin-top:3px}
  .admImpact{font-size:10px;color:var(--txt-mute);margin-top:3px}
  .admDiff{display:grid;gap:4px;margin-top:8px}
  .admDiffRow{font-size:11px;color:var(--txt-dim)}
  .admDiffRow.add{color:var(--ok)}
  .admDiffRow.remove{color:var(--bad)}
  `;
  document.head.appendChild(st);
        }
