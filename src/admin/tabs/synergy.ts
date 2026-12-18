import { CARDS } from '../../sim/content';
import { allSynergies, synergyCount, synergyOf, validateSynergy } from '../../sim/synergy';
import { el, note } from '../fields';
import type { CardDef } from '../../sim/types';

export interface SynergyDeps {
  rerender(): void;
}

function cardsWith(tagOrCat: string, byTag: boolean): CardDef[] {
  return CARDS.filter((c) => (byTag ? c.tags.includes(tagOrCat) : c.cat === tagOrCat));
}

export function tabSynergy(deps: SynergyDeps): HTMLElement {
  const wrap = el('div');
  const list = allSynergies();

  wrap.appendChild(
    note(
      'синергии срабатывают, когда в собранном билде есть карта нужного тега или категории. ниже видно, какие карты включают каждую связку.'
    )
  );
  wrap.appendChild(note(`всего связок: ${synergyCount()} · проверка: ${validateSynergy().length === 0 ? 'без замечаний' : validateSynergy().join('; ')}`));

  for (const s of list) {
    const byTag = Boolean(s.withTag);
    const key = s.withTag ?? s.withCat ?? '';
    const cards = cardsWith(key, byTag);

    const card = el('div', 'admCheck');
    card.appendChild(el('div', 'admSect', s.name));
    card.appendChild(note(s.note));
    card.appendChild(
      note(
        `условие: ${byTag ? 'тег' : 'категория'} «${key}» · карт в описи под условие: ${cards.length}`
      )
    );

    const sample = cards.slice(0, 6).map((c) => c.name).join(', ');
    if (sample) card.appendChild(note(`например: ${sample}${cards.length > 6 ? ' и другие' : ''}`));

    const linked = CARDS.filter((c) => synergyOf(c)?.id === s.id).length;
    card.appendChild(note(`карт, которые сами показывают эту синергию в драфте: ${linked}`));

    wrap.appendChild(card);
  }

  wrap.appendChild(el('div', 'admSect', 'проверка на живом билде'));
  wrap.appendChild(
    note(
      'собери в забеге две карты из условия — синергия появляется в HUD отдельной плашкой и меняет бой. если не появилась, проверь теги карт во вкладке «Баланс».'
    )
  );

  const test = CARDS.slice(0, 3).map((c) => `${c.name}: ${synergyOf(c)?.name ?? '—'}`);
  for (const line of test) wrap.appendChild(note(line));

  void deps;
  return wrap;
}
