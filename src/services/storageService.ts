import {
  DEFAULT_SETTINGS,
  SUPPORTED_LANGUAGES,
  type ExtensionSettings,
  type LanguageOption,
  type SavedWord,
  type SavedWordDetails,
} from '@/types';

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

    const settings: ExtensionSettings = {
      ...DEFAULT_SETTINGS,
      ...(raw as Partial<ExtensionSettings>),
    };

    // A stored language may have been removed from the list since it was chosen.
    const isSupported = SUPPORTED_LANGUAGES.some(
      (lang: LanguageOption): boolean => lang.code === settings.targetLanguage,
    );
    return isSupported
      ? settings
      : { ...settings, targetLanguage: DEFAULT_SETTINGS.targetLanguage };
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
  private pendingWrite: Promise<unknown> = Promise.resolve();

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

  /** Runs read-modify-write cycles one at a time so concurrent changes can't overwrite each other. */
  private update(change: (words: SavedWord[]) => SavedWord[]): Promise<SavedWord[]> {
    const run = async (): Promise<SavedWord[]> => {
      const next = change(await this.listWords());
      await chrome.storage.local.set({ [VOCAB_STORAGE_KEY]: next });
      return next;
    };
    const result = this.pendingWrite.then(run, run);
    this.pendingWrite = result;
    return result;
  }
}
