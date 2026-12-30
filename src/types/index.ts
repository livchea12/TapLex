export type TriggerMode = 'dblclick' | 'alt-click' | 'select';

export type TargetLanguageCode = 'km' | 'vi' | 'zh-CN' | 'ja' | 'fr' | 'es' | 'none';

export type ThemePreference = 'system' | 'light' | 'dark';

export interface LanguageOption {
  code: TargetLanguageCode;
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
  triggerMode: TriggerMode;
  targetLanguage: TargetLanguageCode;
  theme: ThemePreference;
}

export const DEFAULT_SETTINGS: ExtensionSettings = {
  enabled: true,
  triggerMode: 'dblclick',
  targetLanguage: 'km',
  theme: 'system',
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

/** Lookup results that arrive after a word was saved. Only fills fields the entry is missing. */
export type SavedWordDetails = Pick<SavedWord, 'word'> & Partial<Omit<SavedWord, 'word' | 'savedAt'>>;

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

export type LookupErrorCode =
  | 'timeout'
  | 'rate-limited'
  | 'network'
  | 'unavailable'
  /** The extension was updated or reloaded, so this page's content script is orphaned. */
  | 'context-invalidated';

export interface RuntimeResponse<T = unknown> {
  ok: boolean;
  data?: T;
  error?: string;
  code?: LookupErrorCode;
}

export function getLanguageLabel(code: TargetLanguageCode): string {
  const match = SUPPORTED_LANGUAGES.find((lang: LanguageOption): boolean => lang.code === code);
  if (!match) {
    return code;
  }
  return match.code === 'none' ? match.label : `${match.label} (${match.nativeLabel})`;
}

const CURLY_APOSTROPHES = /[\u2018\u2019\u02BC]/g;

/** Words where a trailing 's is a contraction ("it is"), not a possessive. */
const CONTRACTION_BASES = new Set<string>([
  'he', 'she', 'it', 'that', 'this', 'there', 'here', 'let',
  'who', 'what', 'where', 'when', 'why', 'how',
]);

/** Replaces typographic apostrophes one-for-one, so string offsets are preserved. */
export function straightenApostrophes(text: string): string {
  return text.replace(CURLY_APOSTROPHES, "'");
}

function stripPossessive(word: string): string {
  if (!word.endsWith("'s")) {
    return word;
  }
  const base = word.slice(0, -2);
  return CONTRACTION_BASES.has(base) ? word : base;
}

export function normalizeWord(raw: string): string | null {
  const cleaned = straightenApostrophes(raw.normalize('NFC'))
    .replace(/^[^\p{Script=Latin}]+|[^\p{Script=Latin}]+$/gu, '')
    .toLowerCase();
  const trimmed = stripPossessive(cleaned);

  if (trimmed.length < 2 || trimmed.length > 48) {
    return null;
  }

  if (!/^\p{Script=Latin}+(?:['-]\p{Script=Latin}+)*$/u.test(trimmed)) {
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
