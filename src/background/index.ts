import {
  AllowedSitesService,
  domainToMatchPatterns,
  extractDomainsFromOrigins,
  normalizeSiteHost,
} from '@/services/allowedSitesService';
import { FreeDictionaryService } from '@/services/dictionaryService';
import { toErrorCode } from '@/services/http';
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
const allowedSitesService = new AllowedSitesService();
const lookupService = new WordLookupService(
  new FreeDictionaryService(),
  new FallbackTranslationService([
    new GoogleTranslateService(),
    new MyMemoryTranslationService(),
  ]),
);

chrome.runtime.onInstalled.addListener((): void => {
  void chrome.storage.local.remove(LEGACY_CACHE_KEY);
  void allowedSitesService.syncRegisteredScripts();
});

chrome.runtime.onStartup.addListener((): void => {
  void allowedSitesService.syncRegisteredScripts();
});

async function injectIntoMatchingTabs(domain: string): Promise<void> {
  try {
    const tabs = await chrome.tabs.query({ url: domainToMatchPatterns(domain) });
    for (const tab of tabs) {
      if (typeof tab.id === 'number') {
        await injectIntoTab(tab.id);
      }
    }
  } catch {
    // Ignore if tabs cannot be queried; registered script covers future navigations.
  }
}

async function handlePermissionsAdded(added: chrome.permissions.Permissions): Promise<void> {
  const origins = added.origins ?? [];
  const domains = extractDomainsFromOrigins(origins);
  if (domains.length === 0) {
    return;
  }

  let latestDomains: string[] = [];
  for (const domain of domains) {
    latestDomains = await allowedSitesService.addDomain(domain);
  }
  await allowedSitesService.syncRegisteredScripts(latestDomains);

  for (const domain of domains) {
    await injectIntoMatchingTabs(domain);
  }
}

chrome.permissions.onAdded.addListener((added: chrome.permissions.Permissions): void => {
  void handlePermissionsAdded(added);
});

chrome.permissions.onRemoved.addListener((): void => {
  void allowedSitesService.pruneRevokedPermissions();
});

async function injectIntoTab(tabId: number): Promise<void> {
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content.js'],
    });
  } catch {
    // Tab may have navigated away or closed; dynamic registration still covers reloads.
  }
}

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

      case 'COMPLETE_SAVED_WORD': {
        const words = await vocabularyService.completeWord(message.payload);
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

      case 'GET_ALLOWED_SITES': {
        const domains = await allowedSitesService.listDomains();
        return { ok: true, data: domains };
      }

      case 'ADD_ALLOWED_SITE': {
        const domain = normalizeSiteHost(message.payload.domain);
        if (!domain) {
          return { ok: false, error: 'Unsupported website domain.' };
        }
        const domains = await allowedSitesService.addDomain(domain);
        await allowedSitesService.syncRegisteredScripts(domains);
        if (typeof message.payload.tabId === 'number') {
          await injectIntoTab(message.payload.tabId);
        }
        return { ok: true, data: domains };
      }

      case 'REMOVE_ALLOWED_SITE': {
        const domain = normalizeSiteHost(message.payload.domain);
        if (!domain) {
          return { ok: false, error: 'Unsupported website domain.' };
        }
        const domains = await allowedSitesService.removeDomain(domain);
        await allowedSitesService.syncRegisteredScripts(domains);
        try {
          await chrome.permissions.remove({ origins: domainToMatchPatterns(domain) });
        } catch {
          // Ignore if permission was already removed by the user in browser settings.
        }
        return { ok: true, data: domains };
      }

      default:
        return { ok: false, error: 'Unsupported message type.' };
    }
  } catch (error: unknown) {
    const messageText = error instanceof Error ? error.message : 'Unexpected lookup error.';
    return { ok: false, error: messageText, code: toErrorCode(error) };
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
