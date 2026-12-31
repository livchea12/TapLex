// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import popupHtml from '@/popup/popup.html?raw';
import { DEFAULT_SETTINGS, type SavedWord } from '@/types';
import { FAILURE, installFakeBackground, type FakeBackground, type Replies } from './helpers/fakeBackground';

const HOUSE: SavedWord = { word: 'house', translation: 'ផ្ទះ', targetLanguage: 'km', savedAt: 1 };
const requestPermission = vi.fn(async () => true);

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const textOf = (id: string): string => byId(id).textContent ?? '';
const isHidden = (id: string): boolean => byId(id).classList.contains('hidden');

function click(containerId: string, label: string): void {
  const button = Array.from(byId(containerId).querySelectorAll('button')).find(
    (item) => item.textContent === label,
  );
  if (!button) {
    throw new Error(`No "${label}" button in #${containerId}`);
  }
  button.click();
}

async function openPopup(replies: Replies = {}): Promise<FakeBackground> {
  const background = installFakeBackground(replies, {
    tabs: { query: async () => [{ id: 7, url: 'https://www.bbc.com/news' }] },
    permissions: { request: requestPermission },
  });
  vi.resetModules();
  await import('@/popup/index');
  await vi.waitFor(() => expect(textOf('sites-list') && textOf('saved-list')).not.toBe(''));
  return background;
}

beforeEach(() => {
  const parsed = new DOMParser().parseFromString(popupHtml, 'text/html');
  parsed.querySelectorAll('script').forEach((script) => script.remove());
  document.body.innerHTML = parsed.body.innerHTML;
  requestPermission.mockReset().mockResolvedValue(true);
});

afterEach(() => vi.unstubAllGlobals());

describe('loading', () => {
  it('shows the empty messages only when there really is nothing', async () => {
    await openPopup();
    expect(textOf('saved-list')).toContain('No saved words yet');
    expect(textOf('sites-list')).toContain('No allowed sites yet');
    expect(isHidden('popup-notice')).toBe(true);
  });

  it('says so when saved words fail to load, and can retry', async () => {
    const background = await openPopup({ GET_SAVED_WORDS: FAILURE });
    expect(textOf('saved-list')).toContain("Couldn't load your saved words");
    expect(textOf('saved-list')).not.toContain('No saved words yet');
    expect(textOf('saved-count')).toBe('?');

    background.replies.GET_SAVED_WORDS = { ok: true, data: [HOUSE] };
    click('saved-list', 'Retry');
    await vi.waitFor(() => expect(textOf('saved-list')).toContain('ផ្ទះ'));
    expect(textOf('saved-count')).toBe('1');
  });

  it('says so when allowed sites fail to load, and hides the banner', async () => {
    await openPopup({ GET_ALLOWED_SITES: FAILURE });
    expect(textOf('sites-list')).toContain("Couldn't load your allowed sites");
    expect(isHidden('site-banner')).toBe(true);
  });

  it('disables the settings when they fail to load, so they are not overwritten', async () => {
    await openPopup({ GET_SETTINGS: FAILURE });
    expect(textOf('popup-notice')).toContain("Couldn't load your settings");
    expect(byId<HTMLSelectElement>('language-select').disabled).toBe(true);
  });
});

describe('settings', () => {
  const chooseFrench = (): void => {
    const select = byId<HTMLSelectElement>('language-select');
    select.value = 'fr';
    select.dispatchEvent(new Event('change'));
  };

  it('saves a change', async () => {
    const { sendMessage } = await openPopup({
      UPDATE_SETTINGS: { ok: true, data: { ...DEFAULT_SETTINGS, targetLanguage: 'fr' } },
    });
    chooseFrench();
    expect(sendMessage).toHaveBeenCalledWith({
      type: 'UPDATE_SETTINGS',
      payload: { targetLanguage: 'fr' },
    });
  });

  it('puts the control back when saving fails', async () => {
    await openPopup({ UPDATE_SETTINGS: FAILURE });
    chooseFrench();
    await vi.waitFor(() => expect(textOf('popup-notice')).toContain("Couldn't save"));
    expect(byId<HTMLSelectElement>('language-select').value).toBe('km');
  });
});

describe('sites', () => {
  it('allows the current site after confirming', async () => {
    const { sendMessage } = await openPopup({ ADD_ALLOWED_SITE: { ok: true, data: ['bbc.com'] } });
    click('site-banner', 'Allow site');
    expect(requestPermission).not.toHaveBeenCalled();
    click('site-banner', 'Confirm');

    await vi.waitFor(() => expect(textOf('site-banner')).toContain('Allowed on this site'));
    expect(requestPermission).toHaveBeenCalledTimes(1);
    expect(sendMessage).toHaveBeenCalledWith({
      type: 'ADD_ALLOWED_SITE',
      payload: { domain: 'bbc.com', tabId: 7 },
    });
    expect(textOf('sites-count')).toBe('1');
  });

  it('does not add the site when permission is refused', async () => {
    requestPermission.mockResolvedValue(false);
    const { sendMessage } = await openPopup();
    click('site-banner', 'Allow site');
    click('site-banner', 'Confirm');

    await vi.waitFor(() => expect(textOf('popup-notice')).toContain("wasn't given permission"));
    expect(sendMessage).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: 'ADD_ALLOWED_SITE' }),
    );
  });

  it('keeps the site listed when removing it fails', async () => {
    await openPopup({
      GET_ALLOWED_SITES: { ok: true, data: ['bbc.com'] },
      REMOVE_ALLOWED_SITE: FAILURE,
    });
    click('sites-list', 'Remove');
    await vi.waitFor(() => expect(textOf('popup-notice')).toContain("Couldn't remove bbc.com"));
    expect(textOf('sites-list')).toContain('bbc.com');
  });
});

describe('saved words', () => {
  it('keeps the word listed when removing it fails', async () => {
    await openPopup({
      GET_SAVED_WORDS: { ok: true, data: [HOUSE] },
      REMOVE_SAVED_WORD: FAILURE,
    });
    click('saved-list', 'Remove');
    await vi.waitFor(() => expect(textOf('popup-notice')).toContain("Couldn't remove “house”"));
    expect(textOf('saved-list')).toContain('house');
  });

  it('keeps what was typed when saving an edit fails, then saves it', async () => {
    const background = await openPopup({
      GET_SAVED_WORDS: { ok: true, data: [HOUSE] },
      UPDATE_SAVED_WORD_TRANSLATION: FAILURE,
    });
    click('saved-list', 'Edit');
    const input = byId('saved-list').querySelector('input');
    if (!input) {
      throw new Error('No edit field');
    }
    input.value = 'គេហដ្ឋាន';
    click('saved-list', 'Save');
    await vi.waitFor(() => expect(textOf('popup-notice')).toContain("Couldn't save"));
    expect(input.isConnected).toBe(true);
    expect(input.value).toBe('គេហដ្ឋាន');

    background.replies.UPDATE_SAVED_WORD_TRANSLATION = {
      ok: true,
      data: [{ ...HOUSE, translation: 'គេហដ្ឋាន' }],
    };
    click('saved-list', 'Save');
    await vi.waitFor(() => expect(input.isConnected).toBe(false));
    expect(textOf('saved-list')).toContain('គេហដ្ឋាន');
    expect(isHidden('popup-notice')).toBe(true);
  });
});
