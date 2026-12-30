import { FreeDictionaryService } from '@/services/dictionaryService';
import { WordLookupService } from '@/services/lookupService';
import { SettingsService, VocabularyService } from '@/services/storageService';
import {
  FallbackTranslationService,
  GoogleTranslateService,
  MyMemoryTranslationService,
} from '@/services/translationService';
import type { RuntimeMessage, RuntimeResponse } from '@/types';

const LEGACY_CACHE_KEY = 'taplex_lookup_cache_v1';

const settingsService = new SettingsService();
const vocabularyService = new VocabularyService();
const lookupService = new WordLookupService(
  new FreeDictionaryService(),
  new FallbackTranslationService([
    new GoogleTranslateService(),
    new MyMemoryTranslationService(),
  ]),
);

chrome.runtime.onInstalled.addListener((): void => {
  void chrome.storage.local.remove(LEGACY_CACHE_KEY);
});

async function handleRuntimeMessage(message: RuntimeMessage): Promise<RuntimeResponse> {
  try {
    switch (message.type) {
      case 'LOOKUP_DICTIONARY': {
        const result = await lookupService.lookupDictionary(message.payload.word);
        return { ok: true, data: result };
      }

      case 'LOOKUP_TRANSLATION': {
        const targetLanguage =
          message.payload.targetLanguage ?? (await settingsService.getSettings()).targetLanguage;
        const result = await lookupService.lookupTranslation(message.payload.text, targetLanguage);
        return { ok: true, data: result };
      }

      case 'GET_SETTINGS': {
        const settings = await settingsService.getSettings();
        return { ok: true, data: settings };
      }

      case 'UPDATE_SETTINGS': {
        const updated = await settingsService.updateSettings(message.payload);
        return { ok: true, data: updated };
      }

      case 'GET_SAVED_WORDS': {
        const words = await vocabularyService.listWords();
        return { ok: true, data: words };
      }

      case 'SAVE_WORD': {
        const words = await vocabularyService.saveWord(message.payload);
        return { ok: true, data: words };
      }

      case 'REMOVE_SAVED_WORD': {
        const words = await vocabularyService.removeWord(message.payload.word);
        return { ok: true, data: words };
      }

      case 'UPDATE_SAVED_WORD_TRANSLATION': {
        const words = await vocabularyService.updateWordTranslation(
          message.payload.word,
          message.payload.translation,
        );
        return { ok: true, data: words };
      }

      default:
        return { ok: false, error: 'Unsupported message type.' };
    }
  } catch (error: unknown) {
    const messageText = error instanceof Error ? error.message : 'Unexpected lookup error.';
    return { ok: false, error: messageText };
  }
}

chrome.runtime.onMessage.addListener(
  (
    message: RuntimeMessage,
    _sender: chrome.runtime.MessageSender,
    sendResponse: (response: RuntimeResponse) => void,
  ): boolean => {
    void handleRuntimeMessage(message).then(sendResponse);
    return true;
  },
);
