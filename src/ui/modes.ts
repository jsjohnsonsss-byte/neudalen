import { MODES } from '../sim/content';
import { modeUnlocked } from '../sim/campaign';
import { modeFlavor, modeSecondLine } from '../sim/texts';
import { getRepo } from '../store';
import type { ModeDef } from '../sim/types';

export interface ModesDeps {
  onStart(modeId: string): void;
  onClose(): void;
}

interface Info {
  title: string;
  sense: string;
  goal: string;
  note: string;
}

const INFO: Record<string, Info> = {
  campaign: {
    title: 'Контур',
    sense: 'сюжетный узел: один забег — один шаг истории',
    goal: 'пройти узел и вынести добычу',
    note: 'первый раз узлы открываются строго по порядку',
  },
  flow: {
    title: 'Поток',
    sense: 'базовый срез: ровные волны, без сюрпризов',
    goal: 'дожить до выхода и собрать биты',
    note: 'самый выгодный режим для первых заходов',
  },
  race: {
    title: 'Гонка',
    sense: 'призрак соперника рядом, обгон важен',
    goal: 'обогнать призрака по счёту',
    note: 'победа по очкам, а не по времени',
  },
  pressure: {
    title: 'Давление',
    sense: 'минута плотности, передышки нет',
    goal: 'продержаться до конца',
    note: 'множитель очков выше, чем в потоке',
  },
  dark: {
    title: 'Тьма',
    sense: 'поле видно только вокруг носителя',
    goal: 'выжить не видя карты',
    note: 'даёт лучшие записи для описи',
  },
  node: {
    title: 'Узел',
    sense: 'враги идут к терминалу, а не к тебе',
    goal: 'не пустить волну к точке',
    note: 'ты между волной и терминалом',
  },
  chase: {
    title: 'Погоня',
    sense: 'за спиной охотник, которого не убить',
    goal: 'продержаться до конца среза',
    note: 'приём на охотника не трать — он не умирает',
  },
  raid: {
    title: 'Рейд',
    sense: 'пять минут, плотные волны, много элит',
    goal: 'вынести больше и не потерять',
    note: 'нужен собранный билд',
  },
  mutation: {
    title: 'Сбой',
    sense: 'правила забега искажены мутатором',
    goal: 'выжить при изменённых правилах',
    note: 'мутатор виден в начале среза',
  },
  duel: {
    title: 'Дуэль',
    sense: 'против тебя записанный билд другого игрока',
    goal: 'набрать больше очков',
    note: 'зеркальные волны и предметы',
  },
  archive: {
    title: 'Архив',
    sense: 'только редкие сущности, мелочи нет',
    goal: 'собрать записи и косметику',
    note: 'лучший режим для описи',
  },
  dailySeed: {
    title: 'Срез дня',
    sense: 'один seed на всех игроков на сутки',
    goal: 'попасть в суточную таблицу',
    note: 'сбрасывается в 00:00 UTC',
  },
  live_endurance: {
    title: 'Стойкость',
    sense: 'общий seed с соперником, кто дольше',
    goal: 'обогнать по времени и счёту',
    note: 'нужен канал: комната с кодом',
  },
  live_mirror: {
    title: 'Зеркало',
    sense: 'одинаковые волны и одинаковые сундуки',
    goal: 'победить исполнением',
    note: 'условия равные, разница только в игре',
  },
  live_race: {
    title: 'Обгон',
    sense: 'гонка по очкам с видимой полосой',
    goal: 'прийти первым к цели',
    note: 'соперник идёт по той же кривой',
  },
  live_boss: {
    title: 'Общий надзиратель',
    sense: 'один босс на всех участников комнаты',
    goal: 'внести больший вклад в урон',
    note: 'кооперативный срез, не дуэль',
  },
  live_draft: {
    title: 'Драфт',
    sense: 'карты берутся из общего пула комнаты',
    goal: 'выиграть своим билдом',
    note: 'забирай лучшее первым',
  },
  live_passing: {
    title: 'Передай телефон',
    sense: 'два игрока по очереди на одном устройстве',
    goal: 'сравнить результат после двух заходов',
    note: 'работает без сервера',
  },
};

function injectStyle(): void {
  if (document.getElementById('modS')) return;
  const st = document.createElement('style');
  st.id = 'modS';
  st.textContent = `
  .modRoot{position:absolute;inset:0;z-index:19;background:var(--bg-0);color:var(--txt);
    font-family:var(--font-ui);display:flex;flex-direction:column}
  .modTop{padding:calc(10px + env(safe-area-inset-top)) 14px 10px;
    border-bottom:1px solid var(--line-soft);display:flex;gap:10px;align-items:center;flex:0 0 auto}
  .modTop .grow{flex:1;min-width:0}
  .modTop .ttl{font-size:16px;letter-spacing:.14em}
  .modTop .sub{font-size:10px;color:var(--txt-mute);letter-spacing:.06em}
  .modBtn{min-height:40px;padding:0 14px;border-radius:12px;border:1px solid var(--line);
    background:linear-gradient(180deg,var(--bg-3),var(--bg-2));color:var(--txt);
    font-family:inherit;font-size:12px}
  .modBtn.bad{border-color:rgba(255,77,126,.45);color:#FFD9E3}
  .modScroll{flex:1;overflow-y:auto;padding:14px;display:grid;gap:10px;align-content:start}
  .modGroup{font-size:10px;letter-spacing:.2em;text-transform:uppercase;color:var(--txt-mute);
    display:flex;align-items:center;gap:10px;margin-top:8px}
  .modGroup::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,var(--line),transparent)}
  .modCard{display:block;width:100%;text-align:left;padding:14px 16px 14px 18px;
    border-radius:16px;font-family:inherit;color:var(--txt);position:relative;
    background:linear-gradient(180deg,var(--bg-2),var(--bg-1));border:1px solid var(--line-soft);
    white-space:normal;word-break:break-word}
  .modCard:active{border-color:rgba(70,240,144,.45)}
  .modCard::before{content:"";position:absolute;left:6px;top:14px;bottom:14px;width:3px;
    border-radius:2px;background:var(--ok);opacity:.8}
  .modCard.locked::before{background:var(--line)}
  .modCard.locked{opacity:.55}
  .modHead{display:flex;gap:8px;align-items:baseline;margin-bottom:6px}
  .modHead .nm{font-size:15px;flex:1;min-width:0}
  .modHead .go{color:var(--txt-mute);font-size:14px}
  .modSense{font-size:11px;color:var(--txt-dim);line-height:1.5;margin-bottom:4px}
  .modGoal{font-size:11px;color:var(--txt);line-height:1.5}
  .modGoal b{color:var(--ok);font-weight:600}
  .modNote{font-size:10px;color:var(--txt-mute);line-height:1.5;margin-top:6px}
  .modMeta{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
  .modTag{font-size:9px;letter-spacing:.06em;padding:3px 8px;border-radius:8px;
    border:1px solid var(--line-soft);color:var(--txt-mute);white-space:nowrap}
  .modTag.ok{color:var(--ok);border-color:rgba(70,240,144,.35)}
  .modTag.warn{color:var(--warn);border-color:rgba(255,198,92,.35)}
  .modHdr{font-size:11px;color:var(--txt-dim);line-height:1.55}
  `;
  document.head.appendChild(st);
}

function groupOf(m: ModeDef): string {
  if (m.id.startsWith('live_')) return 'канал';
  if (m.id === 'campaign') return 'история';
  if (m.id === 'dailySeed') return 'событие';
  return 'одиночные';
}

function netLabel(m: ModeDef): string {
  if (m.net === 'pass') return 'на одном устройстве';
  if (m.net === 'seed') return 'общий seed';
  return 'один';
}

export function mountModes(host: HTMLElement, deps: ModesDeps): { open(): void; close(): void } {
  injectStyle();

  function render(): void {
    const p = getRepo().campaignGet();
    const order = ['история', 'одиночные', 'событие', 'канал'];
    const openCount = MODES.filter((m) => modeUnlocked(m, p)).length;

    const sections = order
      .map((group) => {
        const list = MODES.filter((m) => groupOf(m) === group);
        if (list.length === 0) return '';

        const cards = list
          .map((m) => {
            const ok = modeUnlocked(m, p);
            const base = INFO[m.id];
            const title = base ? base.title : m.name;
            const sense = base ? base.sense : modeFlavor(m);
            const goal = base ? base.goal : modeSecondLine(m);
            const extra = base ? base.note : modeSecondLine(m);
            const min = Math.round(m.durationSec / 60);
            const reward = m.rewards?.repeat
              ? `${m.rewards.repeat.bits ?? 0} бит · ${m.rewards.repeat.impulse ?? 0} импульсов`
              : 'награда не задана';
            const lock = `откроется в контуре ${m.unlock?.chapter ?? 1}`;

            return `<button class="modCard ${ok ? '' : 'locked'}" data-mode="${m.id}" ${ok ? '' : 'disabled'}>
              <div class="modHead"><div class="nm">${title}</div><div class="go">${ok ? '›' : ''}</div></div>
              <div class="modSense">${sense}</div>
              <div class="modGoal">цель: <b>${goal}</b></div>
              ${extra ? `<div class="modNote">${extra}</div>` : ''}
              <div class="modMeta">
                <span class="modTag">${netLabel(m)}</span>
                <span class="modTag">${min} мин</span>
                <span class="modTag ${ok ? 'ok' : 'warn'}">${ok ? reward : lock}</span>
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
            <div class="sub">${MODES.length} режимов · открыто ${openCount}</div>
          </div>
          <button class="modBtn bad" id="modClose">Назад</button>
        </div>
        <div class="modScroll">
          <div class="modHdr">срез — забег на одну–пять минут. смерть забирает только невынесенное. режимы меняют условия, а не правила боя: плотность, видимость, цель.</div>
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
