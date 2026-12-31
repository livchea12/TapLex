import { createLoadError, getRequiredElement } from '@/popup/dom';
import { clearNotice, showNotice } from '@/popup/notice';
import { sendRuntimeMessage } from '@/services/messaging';
import type { SavedWord } from '@/types';
import { createButton, createElement } from '@/ui/dom';

export class SavedWordsTab {
  private readonly countEl = getRequiredElement('saved-count');
  private readonly listEl = getRequiredElement('saved-list');

  public async initialize(): Promise<void> {
    const response = await sendRuntimeMessage({ type: 'GET_SAVED_WORDS' });
    if (response.ok) {
      this.render(response.data);
      return;
    }
    this.countEl.textContent = '?';
    this.listEl.replaceChildren(
      createLoadError(
        "Couldn't load your saved words. They haven't been deleted.",
        (): void => void this.initialize(),
      ),
    );
  }

  private render(words: SavedWord[]): void {
    this.countEl.textContent = String(words.length);

    if (words.length === 0) {
      this.listEl.replaceChildren(
        createElement(
          'div',
          'empty-state',
          'No saved words yet. Look up a word on any allowed site, then click the star to keep it here.',
        ),
      );
      return;
    }
    this.listEl.replaceChildren(
      ...words.map((item: SavedWord): HTMLElement => this.buildItem(item)),
    );
  }

  private buildItem(item: SavedWord): HTMLElement {
    const translationRow = createElement('div');
    this.showTranslation(translationRow, item);

    const wordEl = createElement('span', 'saved-word', item.word);
    if (item.partOfSpeech) {
      wordEl.append(' ', createElement('span', 'saved-pos', item.partOfSpeech));
    }

    const actions = createElement('div', 'saved-actions');
    actions.append(
      createButton('edit-btn', 'Edit', (): void => this.showEditForm(translationRow, item)),
      createButton('remove-btn', 'Remove', (): void => void this.remove(item.word)),
    );

    const head = createElement('div', 'saved-item-head');
    head.append(wordEl, actions);

    const card = createElement('article', 'saved-item');
    card.append(head, translationRow);
    if (item.definition) {
      card.append(createElement('p', 'saved-meta', item.definition));
    }
    return card;
  }

  private showTranslation(row: HTMLElement, item: SavedWord): void {
    row.replaceChildren();
    if (item.translation) {
      const translation = createElement('div', 'saved-translation', item.translation);
      translation.lang = item.targetLanguage ?? '';
      row.append(translation);
    }
  }

  private showEditForm(row: HTMLElement, item: SavedWord): void {
    const input = createElement('input', 'edit-input');
    input.type = 'text';
    input.value = item.translation ?? '';
    input.placeholder = 'Enter preferred translation…';
    input.setAttribute('aria-label', `Translation of ${item.word}`);

    const saveBtn = createElement('button', 'primary-btn', 'Save');
    saveBtn.type = 'submit';

    const form = createElement('form', 'edit-form');
    form.append(
      input,
      saveBtn,
      createButton('edit-btn', 'Cancel', (): void => this.showTranslation(row, item)),
    );
    form.addEventListener('submit', (event: SubmitEvent): void => {
      event.preventDefault();
      void this.saveTranslation(item.word, input.value);
    });

    row.replaceChildren(form);
    input.focus();
  }

  /** On failure the form stays open, so the reader doesn't lose what they typed. */
  private async saveTranslation(word: string, translation: string): Promise<void> {
    clearNotice();
    const response = await sendRuntimeMessage({
      type: 'UPDATE_SAVED_WORD_TRANSLATION',
      payload: { word, translation },
    });
    if (response.ok) {
      this.render(response.data);
    } else {
      showNotice(`Couldn't save the translation of “${word}”. Try again.`);
    }
  }

  private async remove(word: string): Promise<void> {
    clearNotice();
    const response = await sendRuntimeMessage({ type: 'REMOVE_SAVED_WORD', payload: { word } });
    if (response.ok) {
      this.render(response.data);
    } else {
      showNotice(`Couldn't remove “${word}”. Try again.`);
    }
  }
}
