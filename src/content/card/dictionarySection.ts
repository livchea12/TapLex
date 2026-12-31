import type { WordDefinition, WordMeaning } from '@/types';
import { createButton, createElement } from '@/ui/dom';

export interface DictionarySectionOptions {
  /** Shows a translation of the text in the container. Null when translation is off. */
  translateInto: ((container: HTMLElement, text: string) => void) | null;
  onResize: () => void;
}

function buildDefinition(
  item: WordDefinition,
  translateInto: DictionarySectionOptions['translateInto'],
): HTMLLIElement {
  const li = createElement('li', 'taplex-def-item');
  li.append(createElement('p', '', item.definition));

  if (item.example) {
    li.append(createElement('p', 'taplex-example', `“${item.example}”`));
  }

  if (translateInto) {
    const output = createElement('div', 'taplex-def-translation');
    output.append(
      createButton('taplex-text-btn', 'Translate meaning', (): void =>
        translateInto(output, item.definition),
      ),
    );
    li.append(output);
  }

  return li;
}

export function buildMeaningsSection(
  meanings: WordMeaning[],
  options: DictionarySectionOptions,
): HTMLDivElement {
  const wrapper = createElement('div');
  const tabsRow = createElement('div', 'taplex-pos-tabs');
  const listEl = createElement('ol');

  const renderDefinitions = (meaning: WordMeaning): void => {
    listEl.className =
      meaning.definitions.length > 1 ? 'taplex-definitions numbered' : 'taplex-definitions';
    listEl.replaceChildren(
      ...meaning.definitions.map(
        (item: WordDefinition): HTMLLIElement => buildDefinition(item, options.translateInto),
      ),
    );
    options.onResize();
  };

  if (meanings.length === 1) {
    tabsRow.append(createElement('span', 'taplex-pos-tab', meanings[0].partOfSpeech));
  } else {
    const tabButtons = meanings.map(
      (meaning: WordMeaning, index: number): HTMLButtonElement =>
        createButton('taplex-pos-tab', meaning.partOfSpeech, (): void => {
          selectTab(index);
          renderDefinitions(meaning);
        }),
    );
    const selectTab = (selected: number): void => {
      tabButtons.forEach((btn: HTMLButtonElement, index: number): void => {
        btn.classList.toggle('active', index === selected);
        btn.setAttribute('aria-pressed', String(index === selected));
      });
    };
    selectTab(0);
    tabsRow.append(...tabButtons);
  }

  renderDefinitions(meanings[0]);
  wrapper.append(tabsRow, listEl);
  return wrapper;
}
