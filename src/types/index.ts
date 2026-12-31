
export type TargetLanguageCode = 'km' | 'vi' | 'zh-CN' | 'ja' | 'fr' | 'es';

/** What the reader picked in settings. 'none' turns translation off. */
export type LanguageSetting = TargetLanguageCode | 'none';

export type ThemePreference = 'system' | 'light' | 'dark';

export interface LanguageOption {
  code: LanguageSetting;
  label: string;
  nativeLabel: string;
}

export const SUPPORTED_LANGUAGES: readonly LanguageOption[] = [
  { code: 'km', label: 'Khmer', nativeLabel: 'ខ្មែរ' },
  { code: 'vi', label: 'Vietnamese', nativeLabel: 'Tiếng Việt' },
  { code: 'zh-CN', label: 'Chinese (Simplified)', nativeLabel: '中文' },
  { code: 'ja', label: 'Japanese', nativeLabel: '日本語' },
  { code: 'fr', label: 'French', nativeLabel: 'Français' },
  { code: 'es', label: 'Spanish', nativeLabel: 'Español' },
  { code: 'none', label: 'No Translation', nativeLabel: 'English only' },
];

export interface ExtensionSettings {
  enabled: boolean;
  targetLanguage: LanguageSetting;
  theme: ThemePreference;
}

export const DEFAULT_SETTINGS: ExtensionSettings = {
  enabled: true,
  targetLanguage: 'km',
  theme: 'system',
};

export interface WordDefinition {
  definition: string;
  example?: string;
}

export interface WordMeaning {
  partOfSpeech: string;
  definitions: WordDefinition[];
}

export interface DictionaryData {
  phonetic?: string;
  audioUrl?: string;
  meanings: WordMeaning[];
}

export interface TranslationData {
  text: string;
  alternatives?: string[];
  targetLanguage: TargetLanguageCode;
}

export interface WordLookupResult extends DictionaryData {
  word: string;
  translation?: TranslationData;
}

export interface SavedWord {
  word: string;
  phonetic?: string;
  partOfSpeech?: string;
  definition?: string;
  example?: string;
  translation?: string;
  targetLanguage?: TargetLanguageCode;
  savedAt: number;
}

export type SavedWordDetails = Omit<SavedWord, 'savedAt'>;

export type RuntimeMessage =
  | {
      type: 'LOOKUP_DICTIONARY';
      payload: {
        word: string;
      };
    }
  | {
      type: 'LOOKUP_TRANSLATION';
      payload: {
        text: string;
        targetLanguage: TargetLanguageCode;
      };
    }
  | {
      type: 'GET_SETTINGS';
    }
  | {
      type: 'UPDATE_SETTINGS';
      payload: Partial<ExtensionSettings>;
    }
  | {
      type: 'GET_SAVED_WORDS';
    }
  | {
      type: 'SAVE_WORD';
      payload: SavedWord;
    }
  | {
      type: 'COMPLETE_SAVED_WORD';
      payload: SavedWordDetails;
    }
  | {
      type: 'REMOVE_SAVED_WORD';
      payload: { word: string };
    }
  | {
      type: 'UPDATE_SAVED_WORD_TRANSLATION';
      payload: {
        word: string;
        translation: string;
      };
    }
  | {
      type: 'GET_ALLOWED_SITES';
    }
  | {
      type: 'ADD_ALLOWED_SITE';
      payload: {
        domain: string;
        tabId?: number;
      };
    }
  | {
      type: 'REMOVE_ALLOWED_SITE';
      payload: {
        domain: string;
      };
    };

export type RuntimeMessageType = RuntimeMessage['type'];

export type RuntimeMessageByType<T extends RuntimeMessageType> = Extract<
  RuntimeMessage,
  { type: T }
>;

/** What each message gets back. Senders and handlers are both checked against this. */
export interface RuntimeResponseData {
  LOOKUP_DICTIONARY: DictionaryData | null;
  LOOKUP_TRANSLATION: TranslationData | null;
  GET_SETTINGS: ExtensionSettings;
  UPDATE_SETTINGS: ExtensionSettings;
  GET_SAVED_WORDS: SavedWord[];
  SAVE_WORD: SavedWord[];
  COMPLETE_SAVED_WORD: SavedWord[];
  REMOVE_SAVED_WORD: SavedWord[];
  UPDATE_SAVED_WORD_TRANSLATION: SavedWord[];
  GET_ALLOWED_SITES: string[];
  ADD_ALLOWED_SITE: string[];
  REMOVE_ALLOWED_SITE: string[];
}

export type LookupErrorCode =
  | 'timeout'
  | 'rate-limited'
  | 'network'
  | 'unavailable'
  /** The extension was updated or reloaded, so this page's content script is orphaned. */
  | 'context-invalidated';

export type RuntimeResponse<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; error: string; code?: LookupErrorCode };

export function getTranslationLanguage(settings: ExtensionSettings): TargetLanguageCode | null {
  return settings.targetLanguage === 'none' ? null : settings.targetLanguage;
}

export function getLanguageLabel(code: LanguageSetting): string {
  const match = SUPPORTED_LANGUAGES.find((lang: LanguageOption): boolean => lang.code === code);
  if (!match) {
    return code;
  }
  return match.code === 'none' ? match.label : `${match.label} (${match.nativeLabel})`;
}
