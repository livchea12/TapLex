import { SavedWords, describeFirstSense } from '@/content/savedWords';
import { TooltipView } from '@/content/tooltipView';
import {
  extractSelectedPhrase,
  extractSelectedWord,
  extractWordAtPoint,
  isEditableTarget,
  type ExtractedPhrase,
  type ExtractedWord,
} from '@/content/wordExtractor';
import { normalizeSiteHost } from '@/services/allowedSitesService';
import { sendRuntimeMessage } from '@/services/messaging';
import { watchStorage } from '@/services/storageEvents';
import {
  DEFAULT_SETTINGS,
  getTranslationLanguage,
  type ExtensionSettings,
  type LookupErrorCode,
  type RuntimeResponse,
  type TargetLanguageCode,
  type TranslationData,
  type WordLookupResult,
} from '@/types';

const MIN_DRAG_PX = 3;

let currentSettings: ExtensionSettings = { ...DEFAULT_SETTINGS };
let siteAllowed = true;
let activeRequestId = 0;
let mousePressCount = 0;
let mousePressPoint = { x: 0, y: 0 };
const savedWords = new SavedWords();
const currentSiteHost = normalizeSiteHost(window.location.href);

type TapLexWindow = Window & {
  __taplexInitialized?: boolean;
};

function reportSaveFailure(code: LookupErrorCode | undefined): void {
  if (code === 'context-invalidated') {
    tooltip.showStaleNotice();
  } else {
    tooltip.showSaveError();
  }
}

async function toggleSavedWord(result: WordLookupResult): Promise<boolean> {
  const response = await savedWords.toggle(result);
  if (!response.ok) {
    reportSaveFailure(response.code);
  }
  return savedWords.has(result.word);
}

async function chooseTranslation(word: string, translation: string): Promise<void> {
  const response = await savedWords.chooseTranslation(word, translation);
  if (response && !response.ok) {
    reportSaveFailure(response.code);
  }
}

function requestTranslation(
  text: string,
  targetLanguage: TargetLanguageCode,
): Promise<RuntimeResponse<TranslationData | null>> {
  return sendRuntimeMessage({ type: 'LOOKUP_TRANSLATION', payload: { text, targetLanguage } });
}

const tooltip = new TooltipView({
  onToggleSave: toggleSavedWord,
  onTranslateText: requestTranslation,
  onChooseTranslation: (word: string, translation: string): void =>
    void chooseTranslation(word, translation),
});

function applySettings(settings: ExtensionSettings): void {
  currentSettings = settings;
  tooltip.setTheme(settings.theme);
  if (!settings.enabled) {
    tooltip.hide();
  }
}

async function refreshState(): Promise<void> {
  const [settingsRes, savedRes] = await Promise.all([
    sendRuntimeMessage({ type: 'GET_SETTINGS' }),
    sendRuntimeMessage({ type: 'GET_SAVED_WORDS' }),
  ]);

  if (settingsRes.ok) {
    applySettings(settingsRes.data);
  }
  if (savedRes.ok) {
    savedWords.replaceAll(savedRes.data);
  }
}

async function loadDictionary(
  word: string,
  requestId: number,
  lookUpFullWord?: () => void,
): Promise<void> {
  const response = await sendRuntimeMessage({ type: 'LOOKUP_DICTIONARY', payload: { word } });

  if (response.ok && response.data) {
    savedWords.complete({
      word,
      phonetic: response.data.phonetic,
      ...describeFirstSense(response.data.meanings),
    });
  }
  if (requestId !== activeRequestId) {
    return;
  }
  if (!response.ok) {
    tooltip.failDictionary(
      response.code,
      (): void => void loadDictionary(word, requestId, lookUpFullWord),
    );
  } else if (!response.data && lookUpFullWord) {
    // "electio" isn't a word, so the highlight must have missed a letter of "election".
    lookUpFullWord();
  } else {
    tooltip.updateDictionary(response.data);
  }
}

async function loadTranslation(
  text: string,
  targetLanguage: TargetLanguageCode,
  requestId: number,
): Promise<void> {
  const response = await requestTranslation(text, targetLanguage);

  if (response.ok && response.data) {
    savedWords.complete({ word: text, translation: response.data.text, targetLanguage });
  }
  if (requestId !== activeRequestId) {
    return;
  }
  if (response.ok) {
    tooltip.updateTranslation(response.data);
  } else {
    tooltip.failTranslation(
      response.code,
      (): void => void loadTranslation(text, targetLanguage, requestId),
    );
  }
}

function triggerLookup(extracted: ExtractedWord): void {
  const { word, fullWord, rect, contextSentence } = extracted;
  const requestId = ++activeRequestId;
  const targetLanguage = getTranslationLanguage(currentSettings);

  const lookUpFullWord = fullWord
    ? (): void => triggerLookup({ word: fullWord, rect, contextSentence })
    : undefined;

  tooltip.startLookup({
    word,
    targetLanguage,
    isSaved: savedWords.has(word),
    anchorRect: rect,
    contextSentence,
    fullWord,
    onLookUpFullWord: lookUpFullWord,
  });

  void loadDictionary(word, requestId, lookUpFullWord);
  if (targetLanguage) {
    void loadTranslation(word, targetLanguage, requestId);
  }
}

function triggerPhraseTranslation(
  extracted: ExtractedPhrase,
  targetLanguage: TargetLanguageCode,
): void {
  const { phrase, rect } = extracted;
  const requestId = ++activeRequestId;

  tooltip.startPhraseTranslation(phrase, targetLanguage, savedWords.has(phrase), rect);
  void loadTranslation(phrase, targetLanguage, requestId);
}

function canLookUp(event: MouseEvent): boolean {
  return (
    siteAllowed &&
    currentSettings.enabled &&
    !tooltip.isEventInside(event) &&
    !isEditableTarget(event.target)
  );
}

function handleDoubleClick(event: MouseEvent): void {
  if (!canLookUp(event)) {
    return;
  }

  const extracted = extractSelectedWord() ?? extractWordAtPoint(event.clientX, event.clientY);
  if (extracted) {
    triggerLookup(extracted);
  }
}

function handleAltClick(event: MouseEvent): void {
  if (!event.altKey || !canLookUp(event)) {
    return;
  }

  const extracted = extractWordAtPoint(event.clientX, event.clientY);
  if (extracted) {
    event.preventDefault();
    event.stopPropagation();
    triggerLookup(extracted);
  }
}

/**
 * The mouse was dragged to highlight something. Plain clicks don't count, because a click on a
 * page button can leave an older selection in place. Double-clicks have their own handler.
 */
function isHighlightDrag(event: MouseEvent): boolean {
  const distance = Math.hypot(
    event.clientX - mousePressPoint.x,
    event.clientY - mousePressPoint.y,
  );
  return event.detail < 2 && distance >= MIN_DRAG_PX;
}

function handleMouseUp(event: MouseEvent): void {
  if (!canLookUp(event)) {
    return;
  }

  // Defer one tick so the browser finalizes drag/triple-click selection ranges.
  const pressCount = mousePressCount;
  setTimeout((): void => {
    // In a fast double-click, the second press has already changed the selection by now.
    if (pressCount !== mousePressCount) {
      return;
    }
    const targetLanguage = getTranslationLanguage(currentSettings);
    if (targetLanguage) {
      const phrase = extractSelectedPhrase();
      if (phrase) {
        tooltip.showTranslateTrigger(phrase.rect, (): void => {
          triggerPhraseTranslation(phrase, targetLanguage);
        });
        return;
      }
    }

    const extracted = isHighlightDrag(event) ? extractSelectedWord() : null;
    if (extracted) {
      triggerLookup(extracted);
    }
  }, 0);
}

function handleMouseDown(event: MouseEvent): void {
  mousePressCount += 1;
  mousePressPoint = { x: event.clientX, y: event.clientY };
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

function applyAllowedSites(domains: string[]): void {
  siteAllowed = currentSiteHost !== null && domains.includes(currentSiteHost);
  if (!siteAllowed) {
    tooltip.hide();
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
  document.addEventListener('mousedown', handleMouseDown);
  document.addEventListener('keydown', handleKeyDown);
  watchStorage({
    onSettings: applySettings,
    onSavedWords: (words): void => savedWords.replaceAll(words),
    onAllowedSites: applyAllowedSites,
  });
}

bootstrap();
