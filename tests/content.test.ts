// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ALLOWED_SITES_STORAGE_KEY } from '@/services/allowedSitesService';
import { SETTINGS_STORAGE_KEY } from '@/services/storageService';
import {
  DEFAULT_SETTINGS,
  type DictionaryData,
  type RuntimeResponse,
  type TranslationData,
} from '@/types';
import { FAILURE, installFakeBackground, type FakeBackground } from './helpers/fakeBackground';

const HOUSE_ENTRY: RuntimeResponse<DictionaryData | null> = {
  ok: true,
  data: {
    phonetic: '/haʊs/',
    meanings: [
      { partOfSpeech: 'noun', definitions: [{ definition: 'A building.' }] },
      { partOfSpeech: 'verb', definitions: [{ definition: 'To shelter.' }] },
    ],
  },
};
const HOUSE_TRANSLATION: RuntimeResponse<TranslationData | null> = {
  ok: true,
  data: { text: 'ផ្ទះ', targetLanguage: 'km', alternatives: ['គេហដ្ឋាន'] },
};

let background: FakeBackground;

const root = (): ShadowRoot | null | undefined =>
  document.getElementById('taplex-tooltip-host')?.shadowRoot;
const card = (): HTMLElement | null => root()?.querySelector<HTMLElement>('.taplex-card') ?? null;
const cardText = (): string => card()?.textContent ?? '';

function button(name: string): HTMLButtonElement {
  const found = Array.from(root()?.querySelectorAll('button') ?? []).find(
    (item) => item.textContent === name || item.getAttribute('aria-label') === name,
  );
  if (!found) {
    throw new Error(`No "${name}" button on the card`);
  }
  return found;
}

function select(start: number, end: number): void {
  const text = document.querySelector('p')?.firstChild;
  if (!text) {
    throw new Error('No text to select');
  }
  window.getSelection()?.setBaseAndExtent(text, start, text, end);
}

function doubleClickHouse(): void {
  select(4, 9);
  document.querySelector('p')?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
}

const sentTypes = (): string[] => background.sendMessage.mock.calls.map(([sent]) => sent.type);

beforeAll(async () => {
  // jsdom has no layout, and an empty rectangle means "nothing is selected".
  Range.prototype.getBoundingClientRect = () => new DOMRect(100, 100, 50, 20);
  background = installFakeBackground();
  await import('@/content/index');
});

beforeEach(() => {
  document.body.innerHTML = '<p>The house is old. It has a garden.</p>';
  background.replies.LOOKUP_DICTIONARY = HOUSE_ENTRY;
  background.replies.LOOKUP_TRANSLATION = HOUSE_TRANSLATION;
  background.changeStorage('local', ALLOWED_SITES_STORAGE_KEY, [window.location.hostname]);
  background.changeStorage('local', 'taplex_saved_words_v1', []);
  background.changeStorage('sync', SETTINGS_STORAGE_KEY, DEFAULT_SETTINGS);
  background.sendMessage.mockClear();
});

afterEach(() => {
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
});

describe('looking up a word', () => {
  it('shows the translation and the definition', async () => {
    doubleClickHouse();
    await vi.waitFor(() => expect(cardText()).toContain('A building.'));
    expect(cardText()).toContain('ផ្ទះ');
    expect(cardText()).toContain('/haʊs/');

    button('verb').click();
    expect(cardText()).toContain('To shelter.');
    expect(cardText()).not.toContain('A building.');
  });

  it('shows the definition when translation fails, and can retry', async () => {
    background.replies.LOOKUP_TRANSLATION = { ok: false, error: 'slow', code: 'timeout' };
    doubleClickHouse();
    await vi.waitFor(() => expect(cardText()).toContain('took too long'));
    expect(cardText()).toContain('A building.');

    background.replies.LOOKUP_TRANSLATION = HOUSE_TRANSLATION;
    button('Retry').click();
    await vi.waitFor(() => expect(cardText()).toContain('ផ្ទះ'));
  });

  it('translates the sentence with the word marked', async () => {
    doubleClickHouse();
    button('Translate the whole sentence').click();
    expect(card()?.querySelector('mark')?.textContent).toBe('house');
    await vi.waitFor(() =>
      expect(background.sendMessage).toHaveBeenCalledWith({
        type: 'LOOKUP_TRANSLATION',
        payload: { text: 'The house is old.', targetLanguage: 'km' },
      }),
    );
  });

  it('never asks for a translation when translation is off', async () => {
    background.changeStorage('sync', SETTINGS_STORAGE_KEY, {
      ...DEFAULT_SETTINGS,
      targetLanguage: 'none',
    });
    doubleClickHouse();
    await vi.waitFor(() => expect(cardText()).toContain('A building.'));
    expect(sentTypes()).toEqual(['LOOKUP_DICTIONARY']);
    expect(cardText()).not.toContain('Translate meaning');
  });

  it('uses the default language when the stored one was removed', async () => {
    background.changeStorage('sync', SETTINGS_STORAGE_KEY, { targetLanguage: 'th' });
    doubleClickHouse();
    await vi.waitFor(() =>
      expect(background.sendMessage).toHaveBeenCalledWith({
        type: 'LOOKUP_TRANSLATION',
        payload: { text: 'house', targetLanguage: 'km' },
      }),
    );
  });

  it('does nothing when TapLex is off or the site is no longer allowed', () => {
    background.changeStorage('sync', SETTINGS_STORAGE_KEY, { enabled: false });
    doubleClickHouse();
    expect(card()).toBeNull();

    background.changeStorage('sync', SETTINGS_STORAGE_KEY, DEFAULT_SETTINGS);
    background.changeStorage('local', ALLOWED_SITES_STORAGE_KEY, []);
    doubleClickHouse();
    expect(card()).toBeNull();
  });
});

describe('highlighting a word', () => {
  const send = (type: 'mousedown' | 'mouseup', clientX: number, detail = 1): void => {
    document.body.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX, detail }));
  };
  const nextTick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 5));

  beforeEach(() => {
    document.body.innerHTML = '<p>Their superiority was clear.</p>';
    select(6, 14);
  });

  it('looks up only the highlighted part', async () => {
    send('mousedown', 0);
    send('mouseup', 80);
    await vi.waitFor(() =>
      expect(background.sendMessage).toHaveBeenCalledWith({
        type: 'LOOKUP_DICTIONARY',
        payload: { word: 'superior' },
      }),
    );
  });

  it('offers the whole word, and looks it up when chosen', async () => {
    send('mousedown', 0);
    send('mouseup', 80);
    await vi.waitFor(() => button('Look up “superiority” instead').click());
    expect(background.sendMessage).toHaveBeenLastCalledWith({
      type: 'LOOKUP_TRANSLATION',
      payload: { text: 'superiority', targetLanguage: 'km' },
    });
    expect(cardText()).not.toContain('instead');
  });

  it('switches to the whole word when the highlighted part is not a word', async () => {
    background.sendMessage.mockImplementationOnce(async () => ({ ok: true, data: null }));
    select(6, 16);
    send('mousedown', 0);
    send('mouseup', 80);
    await vi.waitFor(() =>
      expect(background.sendMessage).toHaveBeenCalledWith({
        type: 'LOOKUP_DICTIONARY',
        payload: { word: 'superiority' },
      }),
    );
    expect(card()?.querySelector('.taplex-word')?.textContent).toBe('superiority');
  });

  it('ignores a plain click that leaves an older selection in place', async () => {
    send('mousedown', 300);
    send('mouseup', 300);
    await nextTick();
    expect(card()).toBeNull();
  });

  it('looks a word up once when it is double-clicked', async () => {
    send('mousedown', 0);
    send('mouseup', 0, 1);
    send('mousedown', 0);
    send('mouseup', 0, 2);
    document.querySelector('p')?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    await nextTick();
    expect(cardText()).toContain('superior');
    expect(sentTypes().filter((type) => type === 'LOOKUP_DICTIONARY')).toHaveLength(1);
  });
});

describe('translating a phrase', () => {
  it('offers a button for the selection', async () => {
    select(0, 17);
    document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    await vi.waitFor(() => button('Translate selected phrase with TapLex').click());
    await vi.waitFor(() => expect(cardText()).toContain('ផ្ទះ'));
    expect(cardText()).toContain('The house is old.');
  });
});

describe('saving a word', () => {
  it('saves the first sense, then removes the word', async () => {
    background.replies.SAVE_WORD = { ok: true, data: [] };
    background.replies.REMOVE_SAVED_WORD = { ok: true, data: [] };
    doubleClickHouse();
    await vi.waitFor(() => expect(cardText()).toContain('A building.'));

    button('Save').click();
    await vi.waitFor(() => button('Remove from saved words'));
    expect(background.sendMessage).toHaveBeenCalledWith({
      type: 'SAVE_WORD',
      payload: expect.objectContaining({
        word: 'house',
        definition: 'A building.',
        translation: 'ផ្ទះ',
        targetLanguage: 'km',
      }) as unknown,
    });

    button('Remove from saved words').click();
    await vi.waitFor(() => button('Save'));
    expect(sentTypes()).toContain('REMOVE_SAVED_WORD');
  });

  it('says so and leaves the star off when saving fails', async () => {
    background.replies.SAVE_WORD = FAILURE;
    doubleClickHouse();
    button('Save').click();
    await vi.waitFor(() => expect(cardText()).toContain("Couldn't update your saved words"));
    expect(button('Save')).toBeDefined();
  });

  it('adds results that arrive after the word was saved', async () => {
    let deliver: (reply: RuntimeResponse) => void = () => undefined;
    background.replies.SAVE_WORD = { ok: true, data: [] };
    background.sendMessage.mockImplementationOnce(
      () => new Promise((resolve) => (deliver = resolve)),
    );
    doubleClickHouse();
    button('Save').click();
    await vi.waitFor(() => button('Remove from saved words'));

    deliver(HOUSE_ENTRY);
    await vi.waitFor(() =>
      expect(background.sendMessage).toHaveBeenCalledWith({
        type: 'COMPLETE_SAVED_WORD',
        payload: {
          word: 'house',
          phonetic: '/haʊs/',
          partOfSpeech: 'noun',
          definition: 'A building.',
          example: undefined,
        },
      }),
    );
  });
});

describe('moving the card', () => {
  it('follows the mouse and stays inside the window', () => {
    doubleClickHouse();
    const header = card()?.querySelector('.taplex-header');
    header?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, clientX: 0, clientY: 0 }));
    window.dispatchEvent(new MouseEvent('mousemove', { clientX: 200, clientY: 150 }));
    expect(card()?.style.left).toBe('200px');
    expect(card()?.style.top).toBe('150px');

    window.dispatchEvent(new MouseEvent('mousemove', { clientX: -500, clientY: -500 }));
    expect(card()?.style.left).toBe('12px');

    window.dispatchEvent(new MouseEvent('mouseup'));
    window.dispatchEvent(new MouseEvent('mousemove', { clientX: 300, clientY: 300 }));
    expect(card()?.style.left).toBe('12px');
  });
});
