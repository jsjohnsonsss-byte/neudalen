import { exportBackup, importBackup, describeBackup } from '../../store/backup';
import { getRepo } from '../../store';
import { el, note } from '../fields';

export interface BackupDeps {
  rerender(): void;
}

interface Res {
  ok: boolean;
  text: string;
}

interface View {
  text: string;
  res: Res | null;
}

function stamp(ms: number): string {
  if (!ms) return '—';
  return new Date(ms).toISOString().replace('T', ' ').slice(0, 16);
}

function sizeKb(bytes: number): string {
  if (bytes <= 0) return '0 КБ';
  const kb = bytes / 1024;
  return kb >= 1024 ? `${(kb / 1024).toFixed(1)} МБ` : `${Math.round(kb)} КБ`;
}

export function tabBackup(deps: BackupDeps): HTMLElement {
  const wrap = el('div');

  const view: View = { text: '', res: null };
  function currentRes(): Res | null {
    return view.res;
  }

  function setRes(ok: boolean, text: string): void {
    view.res = { ok, text };
    deps.rerender();
  }

  wrap.appendChild(
    note(
      'копия включает опись игрока и историю владения артефактами. импорт заменяет профиль целиком — не дополняет.'
    )
  );
  wrap.appendChild(note('строку копии можно сохранить файлом: на телефоне это надёжнее, чем выделять текст.'));

  const area = el('textarea', 'admInput');
  area.rows = 8;
  area.style.fontSize = '10px';
  area.style.wordBreak = 'break-all';
  area.placeholder = 'нажми «Создать копию» или вставь строку для импорта';
  area.value = view.text;
  area.addEventListener('input', () => {
    view.text = area.value;
  });
  wrap.appendChild(area);

  const row = el('div', 'admBar');
  row.style.position = 'static';

  const make = el('button', 'admBtn primary', 'Создать копию');
  make.addEventListener('click', () => {
    try {
      view.text = exportBackup(getRepo());
      area.value = view.text;
      const info = describeBackup(view.text);
      setRes(
        true,
        info
          ? `копия готова · ${stamp(info.exportedAt)} · событий ${info.provEvents} · ${sizeKb(info.bytes)}`
          : 'копия готова, но не проходит проверку — не сохраняй её'
      );
    } catch (e) {
      setRes(false, e instanceof Error ? e.message : 'не удалось создать копию');
    }
  });
  row.appendChild(make);

  const check = el('button', 'admBtn', 'Проверить');
  check.addEventListener('click', () => {
    const info = describeBackup(view.text);
    setRes(
      info !== null,
      info
        ? `копия годна · создана ${stamp(info.exportedAt)} · событий истории ${info.provEvents} · ${sizeKb(
            info.bytes
          )}`
        : 'это не копия или она повреждена'
    );
  });
  row.appendChild(check);

  const save = el('button', 'admBtn', 'Сохранить файлом');
  save.addEventListener('click', () => {
    if (!view.text.trim()) {
      setRes(false, 'сначала создай копию');
      return;
    }
    const info = describeBackup(view.text);
    if (!info) {
      setRes(false, 'копия не проходит проверку, файл не создан');
      return;
    }
    const blob = new Blob([view.text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const d = new Date(info.exportedAt || Date.now());
    const name = `neudalen-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(
      d.getDate()
    ).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(
      2,
      '0'
    )}.txt`;
    a.href = url;
    a.download = name;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setRes(true, `файл сохранён: ${name} · ${sizeKb(blob.size)}`);
  });
  row.appendChild(save);

  const file = el('input', 'admInput');
  file.type = 'file';
  file.accept = 'text/plain';
  file.style.display = 'none';
  file.addEventListener('change', () => {
    const f = file.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      view.text = text.trim();
      area.value = view.text;
      const info = describeBackup(view.text);
      setRes(
        info !== null,
        info
          ? `файл прочитан · копия от ${stamp(info.exportedAt)} · событий ${info.provEvents}`
          : 'в файле не копия или она повреждена'
      );
    };
    reader.onerror = () => setRes(false, 'файл не читается');
    reader.readAsText(f);
  });

  const load = el('button', 'admBtn', 'Загрузить файл');
  load.addEventListener('click', () => {
    file.value = '';
    file.click();
  });
  row.appendChild(load);
  wrap.appendChild(file);

  const apply = el('button', 'admBtn bad', 'Импортировать');
  apply.addEventListener('click', () => {
    if (!view.text.trim()) {
      setRes(false, 'строка копии пустая');
      return;
    }
    const info = describeBackup(view.text);
    if (!info) {
      setRes(false, 'копия повреждена: импорт отменён, профиль не тронут');
      return;
    }
    try {
      const done = importBackup(view.text, getRepo());
      setRes(
        true,
        `профиль восстановлен · копия от ${stamp(done.exportedAt)} · событий истории ${done.provEvents}`
      );
    } catch (e) {
      setRes(false, e instanceof Error ? e.message : 'импорт не прошёл');
    }
  });
  row.appendChild(apply);

  wrap.appendChild(row);

  const res = currentRes();
  if (res !== null) {
    wrap.appendChild(el('div', res.ok ? 'admOk' : 'admBad', res.text));
  }

  wrap.appendChild(el('div', 'admSect', 'что делать при сбое'));
  wrap.appendChild(note('1. создай копию сейчас — до любых правок.'));
  wrap.appendChild(note('2. сохрани файлом: строку в чате получатель может обрезать.'));
  wrap.appendChild(note('3. если профиль сломался — загрузи файл, проверь, потом «Импортировать».'));
  wrap.appendChild(note('4. «Проверить» не меняет профиль: кнопка безопасна.'));
  wrap.appendChild(note('5. покупки в сторах копией не переносятся: они привязаны к аккаунту площадки.'));

  wrap.appendChild(el('div', 'admSect', 'границы копии'));
  wrap.appendChild(note('переносится: опись, валюты, инвентарь, заслуги, статусы, тракт, контур, история владения.'));
  wrap.appendChild(note('не переносится: настройки оформления, калибровка спрайтов, лимиты колеса на сервере.'));

  return wrap;
}
