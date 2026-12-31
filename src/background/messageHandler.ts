import type { AllowedSitesService } from '@/services/allowedSitesService';
import { toErrorCode } from '@/services/http';
import type { WordLookupService } from '@/services/lookupService';
import type { SettingsService, VocabularyService } from '@/services/storageService';
import type {
  RuntimeMessage,
  RuntimeMessageByType,
  RuntimeMessageType,
  RuntimeResponse,
  RuntimeResponseData,
} from '@/types';

/** TypeScript reports an error here if a message type has no handler, or has two. */
type MessageHandlers = {
  [T in RuntimeMessageType]: (message: RuntimeMessageByType<T>) => Promise<RuntimeResponseData[T]>;
};

/** Leaves out private members, so tests can pass in a stand-in. */
type PublicOf<T> = Pick<T, keyof T>;

export interface MessageHandlerDeps {
  lookupService: PublicOf<WordLookupService>;
  settingsService: PublicOf<SettingsService>;
  vocabularyService: PublicOf<VocabularyService>;
  allowedSitesService: PublicOf<AllowedSitesService>;
  injectIntoTab: (tabId: number) => Promise<void>;
  removeSitePermissions: (domain: string) => Promise<void>;
}

export function createMessageHandler({
  lookupService,
  settingsService,
  vocabularyService,
  allowedSitesService,
  injectIntoTab,
  removeSitePermissions,
}: MessageHandlerDeps): (message: RuntimeMessage) => Promise<RuntimeResponse> {
  const handlers: MessageHandlers = {
    LOOKUP_DICTIONARY: ({ payload }) => lookupService.lookupDictionary(payload.word),
    LOOKUP_TRANSLATION: ({ payload }) =>
      lookupService.lookupTranslation(payload.text, payload.targetLanguage),

    GET_SETTINGS: () => settingsService.getSettings(),
    UPDATE_SETTINGS: ({ payload }) => settingsService.updateSettings(payload),

    GET_SAVED_WORDS: () => vocabularyService.listWords(),
    SAVE_WORD: ({ payload }) => vocabularyService.saveWord(payload),
    COMPLETE_SAVED_WORD: ({ payload }) => vocabularyService.completeWord(payload),
    REMOVE_SAVED_WORD: ({ payload }) => vocabularyService.removeWord(payload.word),
    UPDATE_SAVED_WORD_TRANSLATION: ({ payload }) =>
      vocabularyService.updateWordTranslation(payload.word, payload.translation),

    GET_ALLOWED_SITES: () => allowedSitesService.listDomains(),
    ADD_ALLOWED_SITE: async ({ payload }) => {
      const domains = await allowedSitesService.addDomain(payload.domain);
      await allowedSitesService.syncRegisteredScripts(domains);
      if (payload.tabId !== undefined) {
        await injectIntoTab(payload.tabId);
      }
      return domains;
    },
    REMOVE_ALLOWED_SITE: async ({ payload }) => {
      const domains = await allowedSitesService.removeDomain(payload.domain);
      await allowedSitesService.syncRegisteredScripts(domains);
      await removeSitePermissions(payload.domain);
      return domains;
    },
  };

  return async (message: RuntimeMessage): Promise<RuntimeResponse> => {
    if (!Object.hasOwn(handlers, message?.type)) {
      return { ok: false, error: 'Unsupported message type.' };
    }
    const handle = handlers[message.type] as (message: RuntimeMessage) => Promise<unknown>;
    try {
      return { ok: true, data: await handle(message) };
    } catch (error: unknown) {
      const text = error instanceof Error ? error.message : 'Unexpected error.';
      return { ok: false, error: text, code: toErrorCode(error) };
    }
  };
}
