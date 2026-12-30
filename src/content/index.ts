import { TooltipView } from '@/content/tooltipView';
import {
  extractSelectedPhrase,
  extractSelectedWord,
  extractWordAtPoint,
  isEditableTarget,
  type ExtractedPhrase,
  type ExtractedWord,
} from '@/content/wordExtractor';
import { ALLOWED_SITES_STORAGE_KEY, normalizeSiteHost } from '@/services/allowedSitesService';
import { sendRuntimeMessage } from '@/services/messaging';
import {
  DEFAULT_SETTINGS,
  type DictionaryData,
  type ExtensionSettings,
  type RuntimeResponse,
  type SavedWord,
  type SavedWordDetails,
  type TargetLanguageCode,
  type TranslationData,
  type WordMeaning,
  type WordLookupResult,
} from '@/types';

let currentSettings: ExtensionSettings = { ...DEFAULT_SETTINGS };
let savedWordSet = new Set<string>();
let siteAllowed = true;
let activeRequestId = 0;
const currentSiteHost = normalizeSiteHost(window.location.href);

type TapLexWindow = Window & {
  __taplexInitialized?: boolean;
};

function isSavedWord(word: string): boolean {
  return savedWordSet.has(word.toLowerCase());
}

/** The first sense is the one shown first on the card, so it is the one that gets saved. */
function describeFirstSense(
  meanings: WordMeaning[],
): Pick<SavedWord, 'partOfSpeech' | 'definition' | 'example'> {
  const firstMeaning = meanings[0];
  const firstDef = firstMeaning?.definitions[0];
  return {
    partOfSpeech: firstMeaning?.partOfSpeech,
    definition: firstDef?.definition,
    example: firstDef?.example,
  };
}

/** Adds results that arrived after the word was saved, even if its card is already closed. */
function completeSavedWord(details: SavedWordDetails): void {
  if (isSavedWord(details.word)) {
    void sendRuntimeMessage<SavedWord[]>({ type: 'COMPLETE_SAVED_WORD', payload: details });
  }
}

function handleChosenTranslation(word: string, translation: string): void {
  if (isSavedWord(word)) {
    void sendRuntimeMessage<SavedWord[]>({
      type: 'UPDATE_SAVED_WORD_TRANSLATION',
      payload: { word, translation },
    });
  }
}

async function toggleSavedWord(result: WordLookupResult): Promise<boolean> {
  const key = result.word.toLowerCase();
  const wasSaved = savedWordSet.has(key);

  // Update the set before the write finishes, so results that arrive meanwhile are still added.
  if (wasSaved) {
    savedWordSet.delete(key);
  } else {
    savedWordSet.add(key);
  }

  const response = await sendRuntimeMessage<SavedWord[]>(
    wasSaved
      ? { type: 'REMOVE_SAVED_WORD', payload: { word: result.word } }
      : {
          type: 'SAVE_WORD',
          payload: {
            word: result.word,
            phonetic: result.phonetic,
            ...describeFirstSense(result.meanings),
            translation: result.translation?.text,
            targetLanguage: result.translation?.targetLanguage ?? currentSettings.targetLanguage,
            savedAt: Date.now(),
          },
        },
  );

  if (response.ok) {
    return !wasSaved;
  }

  if (wasSaved) {
    savedWordSet.add(key);
  } else {
    savedWordSet.delete(key);
  }
  if (response.code === 'context-invalidated') {
    tooltip.showStaleNotice();
  }
  return wasSaved;
}

function requestTranslation(
  text: string,
  targetLanguage: TargetLanguageCode,
): Promise<RuntimeResponse<TranslationData | null>> {
  return sendRuntimeMessage<TranslationData | null>({
    type: 'LOOKUP_TRANSLATION',
    payload: { text, targetLanguage },
  });
}

const tooltip = new TooltipView({
  onToggleSave: toggleSavedWord,
  onTranslateText: (text: string): Promise<RuntimeResponse<TranslationData | null>> =>
    requestTranslation(text, currentSettings.targetLanguage),
  onChooseTranslation: handleChosenTranslation,
});

async function refreshState(): Promise<void> {
  const [settingsRes, savedRes] = await Promise.all([
    sendRuntimeMessage<ExtensionSettings>({ type: 'GET_SETTINGS' }),
    sendRuntimeMessage<SavedWord[]>({ type: 'GET_SAVED_WORDS' }),
  ]);

  if (settingsRes.ok && settingsRes.data) {
    currentSettings = settingsRes.data;
    tooltip.setTheme(currentSettings.theme);
  }

  if (savedRes.ok && Array.isArray(savedRes.data)) {
    savedWordSet = new Set(savedRes.data.map((item: SavedWord): string => item.word.toLowerCase()));
  }
}

async function loadDictionary(word: string, requestId: number): Promise<void> {
  const response = await sendRuntimeMessage<DictionaryData | null>({
    type: 'LOOKUP_DICTIONARY',
    payload: { word },
  });

  if (response.data) {
    completeSavedWord({
      word,
      phonetic: response.data.phonetic,
      ...describeFirstSense(response.data.meanings),
    });
  }
  if (requestId !== activeRequestId) {
    return;
  }
  if (response.ok) {
    tooltip.updateDictionary(response.data ?? null);
  } else {
    tooltip.failDictionary(response.code, (): void => void loadDictionary(word, requestId));
  }
}

async function loadTranslation(
  text: string,
  targetLanguage: TargetLanguageCode,
  requestId: number,
): Promise<void> {
  const response = await requestTranslation(text, targetLanguage);

  if (response.data) {
    completeSavedWord({ word: text, translation: response.data.text, targetLanguage });
  }
  if (requestId !== activeRequestId) {
    return;
  }
  if (response.ok) {
    tooltip.updateTranslation(response.data ?? null);
  } else {
    tooltip.failTranslation(
      response.code,
      (): void => void loadTranslation(text, targetLanguage, requestId),
    );
  }
}

function triggerLookup(extracted: ExtractedWord): void {
  const { word, rect, contextSentence } = extracted;
  const requestId = ++activeRequestId;
  const targetLanguage = currentSettings.targetLanguage;

  tooltip.startLookup(word, targetLanguage, isSavedWord(word), rect, contextSentence);

  void loadDictionary(word, requestId);
  if (targetLanguage !== 'none') {
    void loadTranslation(word, targetLanguage, requestId);
  }
}

function triggerPhraseTranslation(extracted: ExtractedPhrase): void {
  const { phrase, rect } = extracted;
  const requestId = ++activeRequestId;
  const targetLanguage = currentSettings.targetLanguage;

  tooltip.startPhraseTranslation(phrase, targetLanguage, isSavedWord(phrase), rect);

  if (targetLanguage !== 'none') {
    void loadTranslation(phrase, targetLanguage, requestId);
  }
}

function handleDoubleClick(event: MouseEvent): void {
  if (!siteAllowed || !currentSettings.enabled || currentSettings.triggerMode !== 'dblclick') {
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
  if (!siteAllowed || !currentSettings.enabled) {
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
  if (!siteAllowed || !currentSettings.enabled) {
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
    tooltip.setTheme(currentSettings.theme);
    if (!currentSettings.enabled) {
      tooltip.hide();
    }
  }

  if (areaName === 'local' && Array.isArray(changes.taplex_saved_words_v1?.newValue)) {
    const updated = changes.taplex_saved_words_v1.newValue as SavedWord[];
    savedWordSet = new Set(updated.map((item: SavedWord): string => item.word.toLowerCase()));
  }

  if (areaName === 'local' && Array.isArray(changes[ALLOWED_SITES_STORAGE_KEY]?.newValue)) {
    const domains = changes[ALLOWED_SITES_STORAGE_KEY].newValue as string[];
    siteAllowed = currentSiteHost !== null && domains.includes(currentSiteHost);
    if (!siteAllowed) {
      tooltip.hide();
    }
  }
}

function bootstrap(): void {
  const win = window as TapLexWindow;
  if (win.__taplexInitialized) {
    return;
  }
  win.__taplexInitialized = true;

  void refreshState();

  document.addEventListener('dblclick', handleDoubleClick);
  document.addEventListener('click', handleAltClick, true);
  document.addEventListener('mouseup', handleMouseUp);
  document.addEventListener('mousedown', handleOutsideClick);
  document.addEventListener('keydown', handleKeyDown);
  chrome.storage.onChanged.addListener(handleStorageChanges);
}

bootstrap();
