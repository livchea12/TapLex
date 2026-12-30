import { TooltipView } from '@/content/tooltipView';
import {
  extractSelectedPhrase,
  extractSelectedWord,
  extractWordAtPoint,
  isEditableTarget,
  type ExtractedPhrase,
  type ExtractedWord,
} from '@/content/wordExtractor';
import {
  DEFAULT_SETTINGS,
  type DictionaryData,
  type ExtensionSettings,
  type RuntimeMessage,
  type RuntimeResponse,
  type SavedWord,
  type TranslationData,
  type WordLookupResult,
} from '@/types';

let currentSettings: ExtensionSettings = { ...DEFAULT_SETTINGS };
let savedWordSet = new Set<string>();
let activeRequestId = 0;

function sendRuntimeMessage<T>(message: RuntimeMessage): Promise<RuntimeResponse<T>> {
  return new Promise<RuntimeResponse<T>>((resolve): void => {
    chrome.runtime.sendMessage(message, (response: RuntimeResponse<T> | undefined): void => {
      if (chrome.runtime.lastError || !response) {
        resolve({
          ok: false,
          error: chrome.runtime.lastError?.message ?? 'Extension background unavailable.',
        });
        return;
      }
      resolve(response);
    });
  });
}

async function toggleSavedWord(result: WordLookupResult): Promise<boolean> {
  const key = result.word.toLowerCase();
  if (savedWordSet.has(key)) {
    const response = await sendRuntimeMessage<SavedWord[]>({
      type: 'REMOVE_SAVED_WORD',
      payload: { word: result.word },
    });
    if (response.ok) {
      savedWordSet.delete(key);
      return false;
    }
    return true;
  }

  const firstMeaning = result.meanings[0];
  const firstDef = firstMeaning?.definitions[0];
  const payload: SavedWord = {
    word: result.word,
    phonetic: result.phonetic,
    partOfSpeech: firstMeaning?.partOfSpeech,
    definition: firstDef?.definition,
    example: firstDef?.example,
    translation: result.translation?.text,
    targetLanguage: result.translation?.targetLanguage ?? currentSettings.targetLanguage,
    savedAt: Date.now(),
  };

  const response = await sendRuntimeMessage<SavedWord[]>({
    type: 'SAVE_WORD',
    payload,
  });

  if (response.ok) {
    savedWordSet.add(key);
    return true;
  }
  return false;
}

async function translateArbitraryText(text: string): Promise<TranslationData | null> {
  const targetLanguage = currentSettings.targetLanguage;
  if (targetLanguage === 'none') {
    return null;
  }
  const response = await sendRuntimeMessage<TranslationData | null>({
    type: 'LOOKUP_TRANSLATION',
    payload: {
      text,
      targetLanguage,
    },
  });
  return response.ok ? (response.data ?? null) : null;
}

const tooltip = new TooltipView({
  onToggleSave: toggleSavedWord,
  onTranslateText: translateArbitraryText,
});

async function refreshState(): Promise<void> {
  const [settingsRes, savedRes] = await Promise.all([
    sendRuntimeMessage<ExtensionSettings>({ type: 'GET_SETTINGS' }),
    sendRuntimeMessage<SavedWord[]>({ type: 'GET_SAVED_WORDS' }),
  ]);

  if (settingsRes.ok && settingsRes.data) {
    currentSettings = settingsRes.data;
  }

  if (savedRes.ok && Array.isArray(savedRes.data)) {
    savedWordSet = new Set(savedRes.data.map((item: SavedWord): string => item.word.toLowerCase()));
  }
}

function triggerLookup(extracted: ExtractedWord): void {
  const requestId = ++activeRequestId;
  const targetLanguage = currentSettings.targetLanguage;
  const isSaved = savedWordSet.has(extracted.word.toLowerCase());

  tooltip.startLookup(
    extracted.word,
    targetLanguage,
    isSaved,
    extracted.rect,
    extracted.contextSentence,
  );

  void sendRuntimeMessage<DictionaryData | null>({
    type: 'LOOKUP_DICTIONARY',
    payload: { word: extracted.word },
  }).then((response: RuntimeResponse<DictionaryData | null>): void => {
    if (requestId !== activeRequestId) {
      return;
    }
    tooltip.updateDictionary(response.ok ? (response.data ?? null) : null);
  });

  if (targetLanguage !== 'none') {
    void sendRuntimeMessage<TranslationData | null>({
      type: 'LOOKUP_TRANSLATION',
      payload: {
        text: extracted.word,
        targetLanguage,
      },
    }).then((response: RuntimeResponse<TranslationData | null>): void => {
      if (requestId !== activeRequestId) {
        return;
      }
      tooltip.updateTranslation(response.ok ? (response.data ?? null) : null);
    });
  }
}

function triggerPhraseTranslation(extracted: ExtractedPhrase): void {
  const requestId = ++activeRequestId;
  const targetLanguage = currentSettings.targetLanguage;
  const isSaved = savedWordSet.has(extracted.phrase.toLowerCase());

  tooltip.startPhraseTranslation(extracted.phrase, targetLanguage, isSaved, extracted.rect);

  if (targetLanguage === 'none') {
    return;
  }

  void sendRuntimeMessage<TranslationData | null>({
    type: 'LOOKUP_TRANSLATION',
    payload: {
      text: extracted.phrase,
      targetLanguage,
    },
  }).then((response: RuntimeResponse<TranslationData | null>): void => {
    if (requestId !== activeRequestId) {
      return;
    }
    tooltip.updateTranslation(response.ok ? (response.data ?? null) : null);
  });
}

function handleDoubleClick(event: MouseEvent): void {
  if (!currentSettings.enabled || currentSettings.triggerMode !== 'dblclick') {
    return;
  }
  if (tooltip.isEventInside(event) || isEditableTarget(event.target)) {
    return;
  }

  const extracted = extractSelectedWord() ?? extractWordAtPoint(event.clientX, event.clientY);
  if (extracted) {
    triggerLookup(extracted);
  }
}

function handleAltClick(event: MouseEvent): void {
  if (!currentSettings.enabled) {
    return;
  }
  if (!event.altKey) {
    return;
  }
  if (tooltip.isEventInside(event) || isEditableTarget(event.target)) {
    return;
  }

  const extracted = extractWordAtPoint(event.clientX, event.clientY);
  if (extracted) {
    event.preventDefault();
    event.stopPropagation();
    triggerLookup(extracted);
  }
}

function handleMouseUp(event: MouseEvent): void {
  if (!currentSettings.enabled) {
    return;
  }
  if (tooltip.isEventInside(event) || isEditableTarget(event.target)) {
    return;
  }

  // Defer one tick so the browser finalizes drag/triple-click selection ranges.
  setTimeout((): void => {
    if (currentSettings.targetLanguage !== 'none') {
      const phrase = extractSelectedPhrase();
      if (phrase) {
        tooltip.showTranslateTrigger(phrase.rect, (): void => {
          triggerPhraseTranslation(phrase);
        });
        return;
      }
    }

    if (currentSettings.triggerMode === 'select') {
      const extracted = extractSelectedWord();
      if (extracted) {
        triggerLookup(extracted);
      }
    }
  }, 0);
}

function handleOutsideClick(event: MouseEvent): void {
  if (tooltip.isEventInside(event)) {
    return;
  }
  if (event.altKey) {
    return;
  }
  tooltip.hide();
}

function handleKeyDown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    tooltip.hide();
  }
}

function handleStorageChanges(
  changes: Record<string, chrome.storage.StorageChange>,
  areaName: string,
): void {
  if (areaName === 'sync' && changes.taplex_settings_v1?.newValue) {
    currentSettings = {
      ...DEFAULT_SETTINGS,
      ...(changes.taplex_settings_v1.newValue as Partial<ExtensionSettings>),
    };
    if (!currentSettings.enabled) {
      tooltip.hide();
    }
  }

  if (areaName === 'local' && Array.isArray(changes.taplex_saved_words_v1?.newValue)) {
    const updated = changes.taplex_saved_words_v1.newValue as SavedWord[];
    savedWordSet = new Set(updated.map((item: SavedWord): string => item.word.toLowerCase()));
  }
}

function bootstrap(): void {
  void refreshState();

  document.addEventListener('dblclick', handleDoubleClick);
  document.addEventListener('click', handleAltClick, true);
  document.addEventListener('mouseup', handleMouseUp);
  document.addEventListener('mousedown', handleOutsideClick);
  document.addEventListener('keydown', handleKeyDown);
  chrome.storage.onChanged.addListener(handleStorageChanges);
}

bootstrap();
