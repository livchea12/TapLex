import { ALLOWED_SITES_STORAGE_KEY } from '@/services/allowedSitesService';
import { SETTINGS_STORAGE_KEY, VOCAB_STORAGE_KEY, parseSettings } from '@/services/storageService';
import type { ExtensionSettings, SavedWord } from '@/types';

export interface StorageListeners {
  onSettings: (settings: ExtensionSettings) => void;
  onSavedWords: (words: SavedWord[]) => void;
  onAllowedSites: (domains: string[]) => void;
}

export function watchStorage(listeners: StorageListeners): void {
  chrome.storage.onChanged.addListener((changes, areaName): void => {
    const settings: unknown = changes[SETTINGS_STORAGE_KEY]?.newValue;
    if (areaName === 'sync' && settings) {
      listeners.onSettings(parseSettings(settings));
    }
    if (areaName !== 'local') {
      return;
    }

    const words: unknown = changes[VOCAB_STORAGE_KEY]?.newValue;
    if (Array.isArray(words)) {
      listeners.onSavedWords(words as SavedWord[]);
    }
    const domains: unknown = changes[ALLOWED_SITES_STORAGE_KEY]?.newValue;
    if (Array.isArray(domains)) {
      listeners.onAllowedSites(domains as string[]);
    }
  });
}
