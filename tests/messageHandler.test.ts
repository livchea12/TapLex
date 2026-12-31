import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMessageHandler, type MessageHandlerDeps } from '@/background/messageHandler';
import { LookupError } from '@/services/http';
import {
  DEFAULT_SETTINGS,
  type ExtensionSettings,
  type RuntimeMessage,
  type SavedWord,
} from '@/types';

const HOUSE: SavedWord = { word: 'house', targetLanguage: 'km', savedAt: 100 };

function createDeps(): MessageHandlerDeps {
  return {
    lookupService: {
      lookupDictionary: vi.fn(async () => ({ meanings: [] })),
      lookupTranslation: vi.fn(async () => ({ text: 'ផ្ទះ', targetLanguage: 'km' as const })),
    },
    settingsService: {
      getSettings: vi.fn(async () => DEFAULT_SETTINGS),
      updateSettings: vi.fn(async (patch: Partial<ExtensionSettings>) => ({ ...DEFAULT_SETTINGS, ...patch })),
    },
    vocabularyService: {
      listWords: vi.fn(async () => [HOUSE]),
      saveWord: vi.fn(async () => [HOUSE]),
      completeWord: vi.fn(async () => [HOUSE]),
      removeWord: vi.fn(async () => []),
      updateWordTranslation: vi.fn(async () => [HOUSE]),
    },
    allowedSitesService: {
      listDomains: vi.fn(async () => ['bbc.com']),
      addDomain: vi.fn(async (domain: string) => ['bbc.com', domain]),
      removeDomain: vi.fn(async () => []),
      syncRegisteredScripts: vi.fn(async () => undefined),
      pruneRevokedPermissions: vi.fn(async () => []),
    },
    injectIntoTab: vi.fn(async () => undefined),
    removeSitePermissions: vi.fn(async () => undefined),
  };
}

describe('createMessageHandler', () => {
  let deps: MessageHandlerDeps;
  let handle: ReturnType<typeof createMessageHandler>;

  beforeEach(() => {
    deps = createDeps();
    handle = createMessageHandler(deps);
  });

  it('rejects unknown and malformed messages', async () => {
    const rejected = { ok: false, error: 'Unsupported message type.' };
    for (const message of [null, {}, { type: 'NOPE' }, { type: 'toString' }]) {
      expect(await handle(message as RuntimeMessage)).toEqual(rejected);
    }
  });

  it('turns thrown errors into replies with a code', async () => {
    vi.mocked(deps.lookupService.lookupDictionary)
      .mockRejectedValueOnce(new LookupError('rate-limited', 'Too many requests'))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockRejectedValueOnce('not an error object');
    const lookUp = (): ReturnType<typeof handle> =>
      handle({ type: 'LOOKUP_DICTIONARY', payload: { word: 'house' } });

    expect(await lookUp()).toEqual({ ok: false, error: 'Too many requests', code: 'rate-limited' });
    expect(await lookUp()).toEqual({ ok: false, error: 'Failed to fetch', code: 'network' });
    expect(await lookUp()).toEqual({ ok: false, error: 'Unexpected error.', code: 'unavailable' });
  });

  it('passes lookups, settings and saved words to their services', async () => {
    const { lookupService, settingsService, vocabularyService } = deps;

    await handle({ type: 'LOOKUP_DICTIONARY', payload: { word: 'house' } });
    expect(lookupService.lookupDictionary).toHaveBeenCalledWith('house');
    await handle({ type: 'LOOKUP_TRANSLATION', payload: { text: 'house', targetLanguage: 'fr' } });
    expect(lookupService.lookupTranslation).toHaveBeenCalledWith('house', 'fr');

    expect(await handle({ type: 'GET_SETTINGS' })).toEqual({ ok: true, data: DEFAULT_SETTINGS });
    expect(await handle({ type: 'UPDATE_SETTINGS', payload: { enabled: false } })).toEqual({
      ok: true,
      data: { ...DEFAULT_SETTINGS, enabled: false },
    });
    expect(settingsService.updateSettings).toHaveBeenCalledWith({ enabled: false });

    expect(await handle({ type: 'GET_SAVED_WORDS' })).toEqual({ ok: true, data: [HOUSE] });
    await handle({ type: 'SAVE_WORD', payload: HOUSE });
    expect(vocabularyService.saveWord).toHaveBeenCalledWith(HOUSE);
    const details = { word: 'house', definition: 'A building.' };
    await handle({ type: 'COMPLETE_SAVED_WORD', payload: details });
    expect(vocabularyService.completeWord).toHaveBeenCalledWith(details);
    await handle({
      type: 'UPDATE_SAVED_WORD_TRANSLATION',
      payload: { word: 'house', translation: 'ផ្ទះ' },
    });
    expect(vocabularyService.updateWordTranslation).toHaveBeenCalledWith('house', 'ផ្ទះ');
    expect(await handle({ type: 'REMOVE_SAVED_WORD', payload: { word: 'house' } })).toEqual({
      ok: true,
      data: [],
    });
    expect(vocabularyService.removeWord).toHaveBeenCalledWith('house');
  });

  it('starts running on a site when it is allowed, and stops when it is removed', async () => {
    const { allowedSitesService, injectIntoTab, removeSitePermissions } = deps;

    expect(await handle({ type: 'GET_ALLOWED_SITES' })).toEqual({ ok: true, data: ['bbc.com'] });
    expect(
      await handle({ type: 'ADD_ALLOWED_SITE', payload: { domain: 'cnn.com', tabId: 7 } }),
    ).toEqual({ ok: true, data: ['bbc.com', 'cnn.com'] });
    expect(allowedSitesService.syncRegisteredScripts).toHaveBeenLastCalledWith([
      'bbc.com',
      'cnn.com',
    ]);
    expect(injectIntoTab).toHaveBeenCalledWith(7);

    await handle({ type: 'REMOVE_ALLOWED_SITE', payload: { domain: 'cnn.com' } });
    expect(allowedSitesService.removeDomain).toHaveBeenCalledWith('cnn.com');
    expect(allowedSitesService.syncRegisteredScripts).toHaveBeenLastCalledWith([]);
    expect(removeSitePermissions).toHaveBeenCalledWith('cnn.com');
  });

  it('does nothing else when a site cannot be allowed', async () => {
    vi.mocked(deps.allowedSitesService.addDomain).mockImplementationOnce(() => {
      throw new Error('Invalid website domain.');
    });
    expect(
      await handle({ type: 'ADD_ALLOWED_SITE', payload: { domain: 'chrome://extensions', tabId: 7 } }),
    ).toMatchObject({ ok: false, error: 'Invalid website domain.' });
    expect(deps.injectIntoTab).not.toHaveBeenCalled();
  });
});
