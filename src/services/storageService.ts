import { DEFAULT_SETTINGS, type ExtensionSettings, type SavedWord } from '@/types';

const SETTINGS_STORAGE_KEY = 'taplex_settings_v1';
const VOCAB_STORAGE_KEY = 'taplex_saved_words_v1';
const MAX_SAVED_WORDS = 500;

export class SettingsService {
  public async getSettings(): Promise<ExtensionSettings> {
    const stored = await chrome.storage.sync.get(SETTINGS_STORAGE_KEY);
    const raw = stored[SETTINGS_STORAGE_KEY];

    if (!raw || typeof raw !== 'object') {
      return { ...DEFAULT_SETTINGS };
    }

    return {
      ...DEFAULT_SETTINGS,
      ...(raw as Partial<ExtensionSettings>),
    };
  }

  public async updateSettings(patch: Partial<ExtensionSettings>): Promise<ExtensionSettings> {
    const current = await this.getSettings();
    const updated: ExtensionSettings = {
      ...current,
      ...patch,
    };
    await chrome.storage.sync.set({ [SETTINGS_STORAGE_KEY]: updated });
    return updated;
  }
}

export class VocabularyService {
  public async listWords(): Promise<SavedWord[]> {
    const stored = await chrome.storage.local.get(VOCAB_STORAGE_KEY);
    const raw = stored[VOCAB_STORAGE_KEY];
    if (!Array.isArray(raw)) {
      return [];
    }
    return (raw as SavedWord[]).sort(
      (a: SavedWord, b: SavedWord): number => b.savedAt - a.savedAt,
    );
  }

  public async saveWord(entry: SavedWord): Promise<SavedWord[]> {
    const words = await this.listWords();
    const normalizedKey = entry.word.toLowerCase();
    const filtered = words.filter(
      (item: SavedWord): boolean => item.word.toLowerCase() !== normalizedKey,
    );
    const next = [entry, ...filtered].slice(0, MAX_SAVED_WORDS);
    await chrome.storage.local.set({ [VOCAB_STORAGE_KEY]: next });
    return next;
  }

  public async removeWord(word: string): Promise<SavedWord[]> {
    const words = await this.listWords();
    const normalizedKey = word.toLowerCase();
    const next = words.filter(
      (item: SavedWord): boolean => item.word.toLowerCase() !== normalizedKey,
    );
    await chrome.storage.local.set({ [VOCAB_STORAGE_KEY]: next });
    return next;
  }

  public async updateWordTranslation(word: string, translation: string): Promise<SavedWord[]> {
    const words = await this.listWords();
    const normalizedKey = word.toLowerCase();
    const cleaned = translation.trim();
    const next = words.map((item: SavedWord): SavedWord => {
      if (item.word.toLowerCase() !== normalizedKey) {
        return item;
      }
      return {
        ...item,
        translation: cleaned.length > 0 ? cleaned : undefined,
      };
    });
    await chrome.storage.local.set({ [VOCAB_STORAGE_KEY]: next });
    return next;
  }
}
