import { el, label, note, numInput, row, txtInput } from './fields';
import { loadTheme, saveTheme, validateTheme } from '../sim/theme';
import { missingIn, setLang, getLang, keysOf, type Lang } from '../content/locale';
import { summary, exportJson, clear, rows } from '../sim/analytics';
import type { SeasonDef } from '../sim/season';

export function renderThemeTab(): HTMLElement {
  const w = el('div');
  const theme = loadTheme();
  w.appendChild(label('Облик'));
  w.appendChild(note('токены перекрашивают весь интерфейс · оверрайды правят отдельные элементы'));

  for (const [k, v] of Object.entries(theme.tokens)) {
    w.appendChild(
      row(
        k,
        txtInput(v, (next) => {
          theme.tokens[k] = next;
          saveTheme(theme);
        })
      )
    );
  }

  const errs = validateTheme(theme);
  w.appendChild(note(errs.length ? `замечания: ${errs.join(' · ')}` : 'тема проходит проверки контраста и хитбоксов'));
  return w;
}

export function renderLocaleTab(): HTMLElement {
  const w = el('div');
  const lang = getLang();
  w.appendChild(label('Язык'));
  w.appendChild(note(`текущий: ${lang} · ключей: ${keysOf(lang).length}`));

  for (const target of ['ru', 'en'] as Lang[]) {
    const miss = missingIn(target);
    w.appendChild(note(`${target}: отсутствует ${miss.length}${miss.length ? ' → ' + miss.slice(0, 6).join(', ') : ''}`));
  }

  const rus = el('button', 'admBtn', 'Русский');
  rus.addEventListener('click', () => {
    setLang('ru');
    location.reload();
  });
  const eng = el('button', 'admBtn', 'English');
  eng.addEventListener('click', () => {
    setLang('en');
    location.reload();
  });
  w.appendChild(rus);
  w.appendChild(eng);
  w.appendChild(note('смена языка перезагружает приложение: строки собираются один раз при старте'));
  return w;
}

export function renderAnalyticsTab(): HTMLElement {
  const w = el('div');
  const s = summary();
  w.appendChild(label('Метрики'));
  w.appendChild(note(`событий: ${s.total} · средний срез ${s.avgRunSec} с · срезов в день ${s.runsPerDay} · возврат D1-прокси: ${s.d1Proxy ? 'есть' : 'нет'}`));

  const causes = Object.entries(s.deathCauses)
    .map(([k, v]) => `${k}: ${v}`)
    .join(' · ');
  w.appendChild(note(`причины смерти: ${causes || 'нет данных'}`));

  const modes = Object.entries(s.modes)
    .map(([k, v]) => `${k}: ${v}`)
    .join(' · ');
  w.appendChild(note(`режимы: ${modes || 'нет данных'}`));

  const exp = el('button', 'admBtn', 'Экспорт лога');
  exp.addEventListener('click', () => {
    const json = exportJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'neudalen-analytics.json';
    a.click();
    URL.revokeObjectURL(url);
  });
  w.appendChild(exp);

  const clr = el('button', 'admBtn bad', 'Очистить');
  clr.addEventListener('click', () => {
    clear();
    location.reload();
  });
  w.appendChild(clr);

  w.appendChild(note(`последних событий: ${rows().slice(-8).map((r) => r.name).join(', ')}`));
  return w;
}

export function renderSeasonTab(def: SeasonDef): HTMLElement {
  const w = el('div');
  w.appendChild(label('Сезон'));
  w.appendChild(note(`${def.name} · ${def.durationDays} дн. · валюта ${def.seasonCurrency.name} · покупка запрещена: ${!def.seasonCurrency.purchasable}`));

  for (const r of def.rewards) {
    w.appendChild(note(`${r.tier} · ${r.item} · ${r.cost}`));
  }
  for (const f of def.reskin.families) {
    w.appendChild(note(`облик: ${def.reskin.namePrefix}${f} · палитра ${def.reskin.paletteId} · вход ${def.reskin.spawnFx}`));
  }
  for (const m of def.modifiers) {
    w.appendChild(note(`модификатор: ${m.stat} ${m.op} ${m.value}${m.whenFamily ? ' · ' + m.whenFamily : ''}`));
  }

  void numInput;
  return w;
}
