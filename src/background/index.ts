import { createMessageHandler } from '@/background/messageHandler';
import { API_CONFIG } from '@/config/env';
import {
  AllowedSitesService,
  domainToMatchPatterns,
  toUniqueDomains,
} from '@/services/allowedSitesService';
import { FreeDictionaryService } from '@/services/dictionaryService';
import { WordLookupService } from '@/services/lookupService';
import { SettingsService, VocabularyService } from '@/services/storageService';
import {
  FallbackTranslationService,
  GoogleTranslateService,
  MyMemoryTranslationService,
} from '@/services/translationService';
import type { RuntimeMessage, RuntimeResponse } from '@/types';

const settingsService = new SettingsService();
const vocabularyService = new VocabularyService();
const allowedSitesService = new AllowedSitesService();
const lookupService = new WordLookupService(
  new FreeDictionaryService(API_CONFIG.dictionaryApiUrl),
  new FallbackTranslationService([
    ...(API_CONFIG.translateApiUrl ? [new GoogleTranslateService(API_CONFIG.translateApiUrl)] : []),
    new MyMemoryTranslationService(API_CONFIG.myMemoryApiUrl),
  ]),
);

chrome.runtime.onInstalled.addListener((): void => {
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
    // Ignore if tabs cannot be queried
  }
}

async function handlePermissionsAdded(added: chrome.permissions.Permissions): Promise<void> {
  const domains = toUniqueDomains(added.origins ?? []);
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
    // Ignore tabs where scripting is disallowed (e.g. browser-internal pages).
  }
}

async function removeSitePermissions(domain: string): Promise<void> {
  try {
    await chrome.permissions.remove({ origins: domainToMatchPatterns(domain) });
  } catch {
    // Ignore if permission was already removed by the user in browser settings.
  }
}

const handleMessage = createMessageHandler({
  lookupService,
  settingsService,
  vocabularyService,
  allowedSitesService,
  injectIntoTab,
  removeSitePermissions,
});

chrome.runtime.onMessage.addListener(
  (
    message: RuntimeMessage,
    _sender: chrome.runtime.MessageSender,
    sendResponse: (response: RuntimeResponse) => void,
  ): boolean => {
    void handleMessage(message).then(sendResponse);
    return true;
  },
);
