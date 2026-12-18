import { exportBackup, importBackup, describeBackup } from '../../store/backup';
import { getRepo } from '../../store';
import { el, note } from '../fields';

export interface BackupDeps {
  rerender(): void;
}

function stamp(ms: number): string {
  if (!ms) return '—';
  return new Date(ms).toISOString().replace('T', ' ').slice(0, 16);
}

export function tabBackup(deps: BackupDeps): HTMLElement {
  const wrap = el('div');
  let text = '';
  let result: { ok: boolean; text: string } | null = null;

  wrap.appendChild(
    note(
      'копия включает опись игрока и историю владения артефактами. импорт заменяет профиль целиком — не дополняет.'
    )
  );
  wrap.appendChild(note('строка копии длинная: сохрани её в заметки или отправь себе в мессенджер.'));

  const area = el('textarea', 'admInput');
  area.rows = 8;
  area.style.fontSize = '10px';
  area.style.wordBreak = 'break-all';
  area.placeholder = 'вставь сюда строку копии для импорта или нажми «Создать копию»';
  area.value = text;
  area.addEventListener('input', () => {
    text = area.value;
  });
  wrap.appendChild(area);

  const row = el('div', 'admBar');
  row.style.position = 'static';

  const make = el('button', 'admBtn primary', 'Создать копию');
  make.addEventListener('click', () => {
    try {
      text = exportBackup(getRepo());
      area.value = text;
      const info = describeBackup(text);
      result = {
        ok: true,
        text: info
          ? `копия готова · ${stamp(info.exportedAt)} · событий ${info.provEvents} · ${Math.round(
              info.bytes / 1024
            )} КБ`
          : 'копия готова',
      };
    } catch (e) {
      result = { ok: false, text: e instanceof Error ? e.message : 'не удалось создать копию' };
    }
    deps.rerender();
  });
  row.appendChild(make);

  const check = el('button', 'admBtn', 'Проверить');
  check.addEventListener('click', () => {
    const info = describeBackup(text);
    result = info
      ? {
          ok: true,
          text: `копия годна · создана ${stamp(info.exportedAt)} · событий истории ${info.provEvents}`,
        }
      : { ok: false, text: 'это не копия или она повреждена' };
    deps.rerender();
  });
  row.appendChild(check);

  const copy = el('button', 'admBtn', 'Скопировать');
  copy.addEventListener('click', () => {
    const nav = globalThis as unknown as {
      navigator?: { clipboard?: { writeText?: (t: string) => Promise<void> } };
    };
    const clip = nav.navigator?.clipboard?.writeText;
    if (!clip || !text) {
      result = { ok: false, text: 'буфер обмена недоступен: выдели текст и скопируй вручную' };
      deps.rerender();
      return;
    }
    void clip
      .call(nav.navigator?.clipboard, text)
      .then(() => {
        result = { ok: true, text: 'копия в буфере обмена' };
        deps.rerender();
      })
      .catch(() => {
        result = { ok: false, text: 'браузер не дал доступ к буферу' };
        deps.rerender();
      });
  });
  row.appendChild(copy);

  const apply = el('button', 'admBtn bad', 'Импортировать');
  apply.addEventListener('click', () => {
    if (!text.trim()) {
      result = { ok: false, text: 'строка копии пустая' };
      deps.rerender();
      return;
    }
    try {
      const info = importBackup(text, getRepo());
      result = {
        ok: true,
        text: `профиль восстановлен · копия от ${stamp(info.exportedAt)} · событий истории ${info.provEvents}`,
      };
    } catch (e) {
      result = { ok: false, text: e instanceof Error ? e.message : 'импорт не прошёл' };
    }
    deps.rerender();
  });
  row.appendChild(apply);

  wrap.appendChild(row);

  if (result) {
    wrap.appendChild(el('div', result.ok ? 'admOk' : 'admBad', result.text));
  }

  wrap.appendChild(el('div', 'admSect', 'что делать при сбое'));
  wrap.appendChild(note('1. создай копию сейчас — до любых правок.'));
  wrap.appendChild(note('2. если профиль сломался, вставь последнюю копию и нажми «Импортировать».'));
  wrap.appendChild(note('3. проверить копию можно кнопкой «Проверить» — она не меняет профиль.'));
  wrap.appendChild(note('4. копия не переносит покупки в сторах: они привязаны к аккаунту площадки.'));

  return wrap;
}
