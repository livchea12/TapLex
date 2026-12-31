import { SerialQueue } from '@/services/serialQueue';
import {
  DEFAULT_SETTINGS,
  SUPPORTED_LANGUAGES,
  type ExtensionSettings,
  type LanguageOption,
  type SavedWord,
  type SavedWordDetails,
} from '@/types';

export const SETTINGS_STORAGE_KEY = 'taplex_settings_v1';
export const VOCAB_STORAGE_KEY = 'taplex_saved_words_v1';
const MAX_SAVED_WORDS = 500;

export function parseSettings(raw: unknown): ExtensionSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SETTINGS };
  }

  const settings: ExtensionSettings = {
    ...DEFAULT_SETTINGS,
    ...(raw as Partial<ExtensionSettings>),
  };

  // A stored language may have been removed from the list since it was chosen.
  const isSupported = SUPPORTED_LANGUAGES.some(
    (lang: LanguageOption): boolean => lang.code === settings.targetLanguage,
  );
  return isSupported ? settings : { ...settings, targetLanguage: DEFAULT_SETTINGS.targetLanguage };
}

export class SettingsService {
  private readonly writes = new SerialQueue();

  public async getSettings(): Promise<ExtensionSettings> {
    const stored = await chrome.storage.sync.get(SETTINGS_STORAGE_KEY);
    return parseSettings(stored[SETTINGS_STORAGE_KEY]);
  }

  public updateSettings(patch: Partial<ExtensionSettings>): Promise<ExtensionSettings> {
    return this.writes.run(async (): Promise<ExtensionSettings> => {
      const updated: ExtensionSettings = { ...(await this.getSettings()), ...patch };
      await chrome.storage.sync.set({ [SETTINGS_STORAGE_KEY]: updated });
      return updated;
    });
  }
}

function isSameWord(item: SavedWord, word: string): boolean {
  return item.word.toLowerCase() === word.toLowerCase();
}

function fillMissingDetails(item: SavedWord, details: SavedWordDetails): SavedWord {
  const next: SavedWord = { ...item };
  next.phonetic ??= details.phonetic;
  // Part of speech, definition and example belong to one sense, so fill them together.
  if (!item.definition && details.definition) {
    next.partOfSpeech = details.partOfSpeech;
    next.definition = details.definition;
    next.example = details.example;
  }
  if (!item.translation && details.translation) {
    next.translation = details.translation;
    next.targetLanguage = details.targetLanguage ?? item.targetLanguage;
  }
  return next;
}

export class VocabularyService {
  private readonly writes = new SerialQueue();

  public async listWords(): Promise<SavedWord[]> {
    const stored = await chrome.storage.local.get(VOCAB_STORAGE_KEY);
    const raw: unknown = stored[VOCAB_STORAGE_KEY];
    if (!Array.isArray(raw)) {
      return [];
    }
    return (raw as SavedWord[]).sort(
      (a: SavedWord, b: SavedWord): number => b.savedAt - a.savedAt,
    );
  }

  public saveWord(entry: SavedWord): Promise<SavedWord[]> {
    return this.update((words: SavedWord[]): SavedWord[] => {
      const others = words.filter((item: SavedWord): boolean => !isSameWord(item, entry.word));
      return [entry, ...others].slice(0, MAX_SAVED_WORDS);
    });
  }

  /** Adds late lookup results to a saved word. Never overwrites what is already there. */
  public completeWord(details: SavedWordDetails): Promise<SavedWord[]> {
    return this.update((words: SavedWord[]): SavedWord[] =>
      words.map(
        (item: SavedWord): SavedWord =>
          isSameWord(item, details.word) ? fillMissingDetails(item, details) : item,
      ),
    );
  }

  public removeWord(word: string): Promise<SavedWord[]> {
    return this.update((words: SavedWord[]): SavedWord[] =>
      words.filter((item: SavedWord): boolean => !isSameWord(item, word)),
    );
  }

  public updateWordTranslation(word: string, translation: string): Promise<SavedWord[]> {
    const cleaned = translation.trim();
    return this.update((words: SavedWord[]): SavedWord[] =>
      words.map(
        (item: SavedWord): SavedWord =>
          isSameWord(item, word)
            ? { ...item, translation: cleaned.length > 0 ? cleaned : undefined }
            : item,
      ),
    );
  }

  private update(change: (words: SavedWord[]) => SavedWord[]): Promise<SavedWord[]> {
    return this.writes.run(async (): Promise<SavedWord[]> => {
      const next = change(await this.listWords());
      await chrome.storage.local.set({ [VOCAB_STORAGE_KEY]: next });
      return next;
    });
  }
}
