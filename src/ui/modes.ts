import { MODES } from '../sim/content';
import { modeUnlocked } from '../sim/campaign';
import { getRepo } from '../store';
import type { ModeDef } from '../sim/types';

export interface ModesDeps {
  onStart(modeId: string): void;
  onClose(): void;
}

interface ModeInfo {
  title: string;
  line: string;
  goal: string;
}

const INFO: Record<string, ModeInfo> = {
  flow: { title: 'Поток', line: 'базовый фарм и разминка', goal: 'дожить до выхода' },
  race: { title: 'Гонка', line: 'обогнать призрака по глубине', goal: 'набрать счёт быстрее' },
  pressure: { title: 'Давление', line: 'короткий срез на выживание', goal: 'продержаться минуту' },
  dark: { title: 'Тьма', line: 'видно только вокруг себя', goal: 'выжить без карты' },
  node: { title: 'Узел', line: 'оборона терминала', goal: 'не пустить врагов к узлу' },
  chase: { title: 'Погоня', line: 'неубиваемый охотник за спиной', goal: 'продержаться' },
  raid: { title: 'Рейд', line: 'плотные волны, много элит', goal: 'вынести больше всех' },
  mutation: { title: 'Сбой', line: 'случайные мутaторы забега', goal: 'выжить при искажённых правилах' },
  duel: { title: 'Дуэль', line: 'сражение против записанного билда', goal: 'победить зеркало' },
  archive: { title: 'Архив', line: 'только редкие сущности и опись', goal: 'собрать записи' },
  dailySeed: { title: 'Срез дня', line: 'один seed на всех, суточный топ', goal: 'попасть в таблицу' },
  live_endurance: { title: 'Стойкость', line: 'общий seed, кто проживёт дольше', goal: 'обогнать соперника' },
  live_mirror: { title: 'Зеркало', line: 'равные волны и предметы', goal: 'чистый скилл' },
  live_race: { title: 'Обгон', line: 'гонка по очкам с соперником', goal: 'прийти первым' },
  live_boss: { title: 'Общий надзиратель', line: 'один босс на всех', goal: 'внести вклад' },
  live_draft: { title: 'Драфт', line: 'сборка из общего пула', goal: 'выиграть своим билдом' },
  live_passing: { title: 'Передай телефон', line: 'два игрока на одном устройстве', goal: 'сравнить результат' },
  campaign: { title: 'Контур', line: 'сюжетный узел', goal: 'пройти историю' },
};

function injectStyle(): void {
  if (document.getElementById('modS')) return;
  const st = document.createElement('style');
  st.id = 'modS';
  st.textContent = `
  .modRoot{position:absolute;inset:0;z-index:19;background:var(--bg-0);color:var(--txt);
    font-family:var(--font-ui);display:flex;flex-direction:column}
  .modTop{padding:calc(10px + env(safe-area-inset-top)) 14px 10px;
    border-bottom:1px solid var(--line-soft);display:flex;gap:10px;align-items:center;
    background:linear-gradient(180deg,rgba(18,26,38,.7),transparent)}
  .modTop .grow{flex:1}
  .modTop .ttl{font-size:16px;letter-spacing:.14em}
  .modTop .sub{font-size:10px;color:var(--txt-mute);letter-spacing:.06em}
  .modBtn{min-height:40px;padding:0 14px;border-radius:12px;border:1px solid var(--line);
    background:linear-gradient(180deg,var(--bg-3),var(--bg-2));color:var(--txt);
    font-family:inherit;font-size:12px}
  .modBtn.bad{border-color:rgba(255,77,126,.45);color:#FFD9E3}
  .modScroll{flex:1;overflow-y:auto;padding:14px;display:grid;gap:10px;align-content:start}
  .modGroup{font-size:10px;letter-spacing:.2em;text-transform:uppercase;color:var(--txt-mute);
    display:flex;align-items:center;gap:10px;margin-top:6px}
  .modGroup::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,var(--line),transparent)}
  .modCard{display:grid;gap:6px;width:100%;text-align:left;padding:14px 16px;
    border-radius:16px;font-family:inherit;color:var(--txt);position:relative;overflow:hidden;
    background:linear-gradient(180deg,var(--bg-2),var(--bg-1));border:1px solid var(--line-soft)}
  .modCard:active{border-color:rgba(70,240,144,.45)}
  .modCard::before{content:"";position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--ok);opacity:.75}
  .modCard.locked::before{background:var(--line)}
  .modCard.locked{opacity:.5}
  .modCard .row{display:flex;gap:8px;align-items:baseline}
  .modCard .nm{font-size:15px}
  .modCard .ln{font-size:11px;color:var(--txt-dim);line-height:1.45}
  .modCard .meta{display:flex;gap:6px;flex-wrap:wrap;margin-top:2px}
  .modCard .tag{font-size:9px;letter-spacing:.06em;padding:3px 7px;border-radius:8px;
    border:1px solid var(--line-soft);color:var(--txt-mute)}
  .modCard .tag.ok{color:var(--ok);border-color:rgba(70,240,144,.35)}
  .modCard .tag.warn{color:var(--warn);border-color:rgba(255,198,92,.35)}
  .modCard .go{color:var(--txt-mute);font-size:13px}
  `;
  document.head.appendChild(st);
}

function groupOf(m: ModeDef): string {
  if (m.id.startsWith('live_')) return 'канал';
  if (m.id === 'campaign') return 'история';
  if (m.id === 'dailySeed') return 'событие';
  return 'один';
}

function netLabel(m: ModeDef): string {
  if (m.net === 'pass') return 'вдвоём';
  if (m.net === 'seed') return 'общий seed';
  return 'один';
}

export function mountModes(host: HTMLElement, deps: ModesDeps): { open(): void; close(): void } {
  injectStyle();

  function render(): void {
    const p = getRepo().campaignGet();
    const order = ['история', 'один', 'событие', 'канал'];

    const sections = order
      .map((group) => {
        const list = MODES.filter((m) => groupOf(m) === group);
        if (list.length === 0) return '';

        const cards = list
          .map((m) => {
            const ok = modeUnlocked(m, p);
            const info = INFO[m.id] ?? { title: m.name, line: 'режим', goal: '—' };
            const min = Math.round(m.durationSec / 60);
            const lock = ok ? '' : `нужен контур ${m.unlock?.chapter ?? 1}`;
            const reward = m.rewards?.repeat
              ? `${m.rewards.repeat.bits ?? 0} бит · ${m.rewards.repeat.impulse ?? 0} имп.`
              : '—';

            return `<button class="modCard ${ok ? '' : 'locked'}" data-mode="${m.id}" ${ok ? '' : 'disabled'}>
              <div class="row"><div class="nm">${info.title}</div><div class="go">${ok ? '›' : ''}</div></div>
              <div class="ln">${info.line}</div>
              <div class="ln">цель: ${info.goal}</div>
              <div class="meta">
                <span class="tag">${netLabel(m)}</span>
                <span class="tag">${min} мин</span>
                <span class="tag ${ok ? 'ok' : 'warn'}">${ok ? reward : lock}</span>
              </div>
            </button>`;
          })
          .join('');

        return `<div class="modGroup">${group}</div>${cards}`;
      })
      .join('');

    host.innerHTML = `
      <div class="modRoot">
        <div class="modTop">
          <div class="grow">
            <div class="ttl">Срезы</div>
            <div class="sub">${MODES.length} режимов · открыто ${MODES.filter((m) => modeUnlocked(m, p)).length}</div>
          </div>
          <button class="modBtn bad" id="modClose">Назад</button>
        </div>
        <div class="modScroll">
          <div class="ln" style="font-size:11px;color:var(--txt-dim);line-height:1.5">
            каждый срез — отдельный забег на 1–5 минут. смерть забирает только невынесенное.
          </div>
          ${sections}
        </div>
      </div>`;

    host.querySelector<HTMLButtonElement>('#modClose')?.addEventListener('click', () => deps.onClose());
    host.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => deps.onStart(btn.dataset.mode ?? 'flow'));
    });
  }

  return {
    open(): void {
      host.hidden = false;
      render();
    },
    close(): void {
      host.hidden = true;
      host.innerHTML = '';
    },
  };
}
