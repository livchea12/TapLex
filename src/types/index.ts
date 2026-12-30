export type TriggerMode = 'dblclick' | 'alt-click' | 'select';

export type TargetLanguageCode = 'km' | 'th' | 'vi' | 'zh-CN' | 'ja' | 'fr' | 'es' | 'none';

export interface LanguageOption {
  code: TargetLanguageCode;
  label: string;
  nativeLabel: string;
}

export const SUPPORTED_LANGUAGES: readonly LanguageOption[] = [
  { code: 'km', label: 'Khmer', nativeLabel: 'ខ្មែរ' },
  { code: 'th', label: 'Thai', nativeLabel: 'ไทย' },
  { code: 'vi', label: 'Vietnamese', nativeLabel: 'Tiếng Việt' },
  { code: 'zh-CN', label: 'Chinese (Simplified)', nativeLabel: '中文' },
  { code: 'ja', label: 'Japanese', nativeLabel: '日本語' },
  { code: 'fr', label: 'French', nativeLabel: 'Français' },
  { code: 'es', label: 'Spanish', nativeLabel: 'Español' },
  { code: 'none', label: 'No Translation', nativeLabel: 'English only' },
];

export interface ExtensionSettings {
  enabled: boolean;
  triggerMode: TriggerMode;
  targetLanguage: TargetLanguageCode;
}

export const DEFAULT_SETTINGS: ExtensionSettings = {
  enabled: true,
  triggerMode: 'dblclick',
  targetLanguage: 'km',
};

export interface WordDefinition {
  definition: string;
  example?: string;
  synonyms: string[];
}

export interface WordMeaning {
  partOfSpeech: string;
  definitions: WordDefinition[];
}

export interface DictionaryData {
  word: string;
  phonetic?: string;
  audioUrl?: string;
  meanings: WordMeaning[];
}

export interface TranslationData {
  text: string;
  alternatives?: string[];
  targetLanguage: TargetLanguageCode;
  provider: string;
}

export interface WordLookupResult {
  word: string;
  phonetic?: string;
  audioUrl?: string;
  meanings: WordMeaning[];
  translation?: TranslationData;
  dictionaryFound: boolean;
}

export interface SavedWord {
  word: string;
  phonetic?: string;
  partOfSpeech?: string;
  definition?: string;
  example?: string;
  translation?: string;
  targetLanguage: TargetLanguageCode;
  savedAt: number;
}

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
        targetLanguage?: TargetLanguageCode;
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
      type: 'REMOVE_SAVED_WORD';
      payload: { word: string };
    }
  | {
      type: 'UPDATE_SAVED_WORD_TRANSLATION';
      payload: {
        word: string;
        translation: string;
      };
    };

export interface RuntimeResponse<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
}

export function getLanguageLabel(code: TargetLanguageCode): string {
  const match = SUPPORTED_LANGUAGES.find((lang: LanguageOption): boolean => lang.code === code);
  if (!match) {
    return code;
  }
  return match.code === 'none' ? match.label : `${match.label} (${match.nativeLabel})`;
}

export function normalizeWord(raw: string): string | null {
  const trimmed = raw
    .trim()
    .replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, '')
    .toLowerCase();

  if (trimmed.length < 2 || trimmed.length > 48) {
    return null;
  }

  if (!/^[a-z]+(?:['-][a-z]+)*$/.test(trimmed)) {
    return null;
  }

  return trimmed;
}

const MAX_PHRASE_LENGTH = 500;

export function normalizePhrase(raw: string): string | null {
  const collapsed = raw.replace(/\s+/g, ' ').trim();

  if (collapsed.length < 2 || collapsed.length > MAX_PHRASE_LENGTH) {
    return null;
  }

  if (!/[a-zA-Z]/.test(collapsed)) {
    return null;
  }

  return collapsed;
}
