import {
  getLanguageLabel,
  type DictionaryData,
  type TargetLanguageCode,
  type TranslationData,
  type WordLookupResult,
  type WordMeaning,
} from '@/types';

export interface TooltipCallbacks {
  onToggleSave: (result: WordLookupResult) => Promise<boolean>;
  onTranslateText: (text: string) => Promise<TranslationData | null>;
}

const TOOLTIP_HOST_ID = 'taplex-tooltip-host';
const VIEWPORT_MARGIN = 12;
const VERTICAL_GAP = 10;

type IconKind = 'audio' | 'star' | 'star-filled' | 'close' | 'copy' | 'check' | 'translate';

const TOOLTIP_STYLES = `
:host {
  all: initial;
  position: fixed;
  top: 0;
  left: 0;
  z-index: 2147483647;
  pointer-events: none;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans Khmer", "Khmer OS Siemreap", "Leelawadee UI", sans-serif;
}

* {
  box-sizing: border-box;
}

.taplex-trigger-pill {
  pointer-events: auto;
  position: fixed;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 11px;
  background: #ffffff;
  color: #1e293b;
  border: 1px solid #dbe6f5;
  border-radius: 999px;
  box-shadow: 0 6px 18px rgba(15, 23, 42, 0.09), 0 2px 5px rgba(15, 23, 42, 0.04);
  font-size: 12.5px;
  font-weight: 600;
  line-height: 1;
  cursor: pointer;
  animation: taplexFadeIn 120ms ease-out;
  transition: background 120ms ease, border-color 120ms ease, color 120ms ease, transform 120ms ease;
}

.taplex-trigger-pill svg {
  width: 14px;
  height: 14px;
  color: #3b82f6;
  flex-shrink: 0;
}

.taplex-trigger-pill:hover {
  background: #f0f7ff;
  border-color: #93c5fd;
  color: #2563eb;
}

.taplex-card {
  pointer-events: auto;
  position: fixed;
  width: 350px;
  max-width: calc(100vw - 24px);
  max-height: 440px;
  overflow-y: auto;
  background: #ffffff;
  color: #1e293b;
  border: 1px solid #e6edf5;
  border-radius: 14px;
  box-shadow: 0 12px 30px rgba(15, 23, 42, 0.1), 0 3px 10px rgba(15, 23, 42, 0.04);
  padding: 15px 17px 13px;
  line-height: 1.55;
  font-size: 13.5px;
  animation: taplexFadeIn 140ms ease-out;
  scrollbar-width: thin;
  scrollbar-color: #d8e2ee transparent;
}

.taplex-card.dragging {
  user-select: none;
  box-shadow: 0 18px 40px rgba(15, 23, 42, 0.15), 0 4px 12px rgba(15, 23, 42, 0.06);
}

.taplex-card.dragging .taplex-header {
  cursor: grabbing;
}

@keyframes taplexFadeIn {
  from {
    opacity: 0;
    transform: translateY(3px) scale(0.985);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.taplex-hidden {
  display: none !important;
}

.taplex-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 11px;
  cursor: grab;
  user-select: none;
}

.taplex-word-group {
  min-width: 0;
}

.taplex-word {
  margin: 0;
  font-size: 19px;
  font-weight: 700;
  color: #1e293b;
  letter-spacing: -0.015em;
  line-height: 1.25;
  word-break: break-word;
}

.taplex-phrase-badge {
  display: inline-block;
  font-size: 11px;
  font-weight: 600;
  color: #3b82f6;
  background: #f0f7ff;
  border: 1px solid #dbeafe;
  border-radius: 999px;
  padding: 2px 9px;
}

.taplex-phrase-source {
  margin: 0 0 11px 0;
  padding: 8px 10px;
  background: #f8fafc;
  border-radius: 9px;
  color: #475569;
  font-size: 13px;
  line-height: 1.5;
  max-height: 92px;
  overflow-y: auto;
  word-break: break-word;
}

.taplex-phonetic {
  font-size: 12.5px;
  color: #64748b;
  margin-top: 2px;
}

.taplex-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.taplex-icon-btn {
  border: 1px solid transparent;
  background: transparent;
  color: #64748b;
  border-radius: 8px;
  width: 28px;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  padding: 0;
  transition: background 120ms ease, border-color 120ms ease, color 120ms ease;
}

.taplex-icon-btn svg {
  width: 15px;
  height: 15px;
  display: block;
}

.taplex-icon-btn:hover {
  background: #f0f7ff;
  border-color: #dbeafe;
  color: #3b82f6;
}

.taplex-icon-btn.saved {
  background: #fefce8;
  border-color: #fef08a;
  color: #ca8a04;
}

.taplex-icon-btn.copied {
  background: #f0fdf4;
  border-color: #bbf7d0;
  color: #16a34a;
}

.taplex-translation-box {
  background: #f8fbff;
  border: 1px solid #e4eef9;
  border-radius: 10px;
  padding: 9px 12px;
  margin-bottom: 12px;
}

.taplex-translation-label {
  font-size: 10.5px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #60a5fa;
  margin-bottom: 3px;
}

.taplex-translation-text {
  font-size: 15.5px;
  font-weight: 600;
  color: #1e293b;
  font-family: "Noto Sans Khmer", "Khmer OS Siemreap", "Khmer OS Battambang", "Leelawadee UI", sans-serif;
  line-height: 1.65;
  word-break: break-word;
}

.taplex-alt-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px solid #e8f0f9;
}

.taplex-alt-label {
  font-size: 11px;
  color: #94a3b8;
  font-weight: 500;
}

.taplex-alt-chip {
  border: 1px solid #e0ecfc;
  background: #ffffff;
  color: #475569;
  border-radius: 999px;
  padding: 2px 8px;
  font-size: 12.5px;
  font-family: "Noto Sans Khmer", "Khmer OS Siemreap", "Khmer OS Battambang", "Leelawadee UI", sans-serif;
  cursor: pointer;
  transition: background 120ms ease, border-color 120ms ease, color 120ms ease;
}

.taplex-alt-chip:hover {
  background: #f0f7ff;
  border-color: #93c5fd;
  color: #2563eb;
}

.taplex-context-section {
  margin-bottom: 12px;
}

.taplex-context-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border: 1px solid #e6edf5;
  background: #ffffff;
  color: #3b82f6;
  border-radius: 8px;
  padding: 4px 9px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background 120ms ease, border-color 120ms ease;
}

.taplex-context-btn:hover {
  background: #f0f7ff;
  border-color: #dbeafe;
}

.taplex-context-btn svg {
  width: 13px;
  height: 13px;
}

.taplex-context-box {
  background: #f8fbff;
  border: 1px solid #e4eef9;
  border-radius: 10px;
  padding: 9px 11px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.taplex-context-sentence {
  margin: 0;
  font-size: 12.5px;
  color: #64748b;
  line-height: 1.5;
}

.taplex-context-sentence strong {
  color: #1e293b;
  font-weight: 700;
}

.taplex-context-translation {
  margin: 0;
  font-size: 13.5px;
  font-weight: 600;
  color: #1e293b;
  font-family: "Noto Sans Khmer", "Khmer OS Siemreap", "Khmer OS Battambang", "Leelawadee UI", sans-serif;
  line-height: 1.6;
}

.taplex-def-translate-btn {
  margin-top: 4px;
  border: none;
  background: transparent;
  color: #3b82f6;
  font-size: 11.5px;
  font-weight: 600;
  padding: 0;
  cursor: pointer;
}

.taplex-def-translate-btn:hover {
  text-decoration: underline;
}

.taplex-def-translation {
  margin: 4px 0 0 0;
  font-size: 13px;
  color: #3b82f6;
  font-family: "Noto Sans Khmer", "Khmer OS Siemreap", "Khmer OS Battambang", "Leelawadee UI", sans-serif;
  line-height: 1.6;
}

.taplex-pos-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 11px;
}

.taplex-pos-tab {
  border: 1px solid #e6edf5;
  background: #f8fafc;
  color: #64748b;
  border-radius: 999px;
  padding: 3px 10px;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  text-transform: lowercase;
  transition: background 120ms ease, border-color 120ms ease, color 120ms ease;
}

.taplex-pos-tab:hover {
  background: #f0f7ff;
  border-color: #dbeafe;
  color: #3b82f6;
}

.taplex-pos-tab.active {
  background: #3b82f6;
  border-color: #3b82f6;
  color: #ffffff;
}

.taplex-definitions {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.taplex-def-item {
  padding-left: 11px;
  border-left: 2px solid #e6edf5;
}

.taplex-def-text {
  color: #334155;
  margin: 0;
}

.taplex-example {
  margin: 4px 0 0 0;
  font-size: 12.5px;
  color: #64748b;
  font-style: italic;
}

.taplex-muted {
  color: #94a3b8;
  font-size: 12.5px;
  margin: 4px 0 0 0;
}

.taplex-loading {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #64748b;
  font-size: 12.5px;
  padding: 4px 0;
}

.taplex-spinner {
  width: 14px;
  height: 14px;
  border: 2px solid #dbeafe;
  border-top-color: #60a5fa;
  border-radius: 50%;
  flex-shrink: 0;
  animation: taplexSpin 700ms linear infinite;
}

@keyframes taplexSpin {
  to {
    transform: rotate(360deg);
  }
}

.taplex-error {
  color: #dc2626;
  background: #fef2f2;
  border: 1px solid #fee2e2;
  border-radius: 10px;
  padding: 10px 12px;
  font-size: 13px;
}

.taplex-footer {
  margin-top: 13px;
  padding-top: 8px;
  border-top: 1px solid #f1f5f9;
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 11px;
  color: #94a3b8;
}
`;

export class TooltipView {
  private readonly callbacks: TooltipCallbacks;
  private host: HTMLDivElement | null = null;
  private shadowRoot: ShadowRoot | null = null;
  private triggerPill: HTMLButtonElement | null = null;
  private card: HTMLDivElement | null = null;
  private currentAnchorRect: DOMRect | null = null;

  private wordEl: HTMLHeadingElement | null = null;
  private phoneticEl: HTMLDivElement | null = null;
  private copyBtn: HTMLButtonElement | null = null;
  private translationSlot: HTMLDivElement | null = null;
  private contextSlot: HTMLDivElement | null = null;
  private dictionarySlot: HTMLDivElement | null = null;
  private errorSlot: HTMLDivElement | null = null;

  private currentResult: WordLookupResult | null = null;
  private currentTargetLanguage: TargetLanguageCode = 'km';
  private isPhraseMode = false;
  private dictionaryDone = false;
  private translationDone = false;
  private hasBeenDragged = false;
  private cleanupDragListeners: (() => void) | null = null;

  public constructor(callbacks: TooltipCallbacks) {
    this.callbacks = callbacks;
  }

  public isEventInside(event: Event): boolean {
    if (!this.host) {
      return false;
    }
    const path = event.composedPath();
    return path.includes(this.host);
  }

  public showTranslateTrigger(anchorRect: DOMRect, onTrigger: () => void): void {
    this.hide();
    const shadow = this.ensureShadowRoot();
    this.currentAnchorRect = anchorRect;

    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'taplex-trigger-pill';
    pill.setAttribute('aria-label', 'Translate selected phrase with TapLex');

    const label = document.createElement('span');
    label.textContent = 'Translate';
    pill.append(this.createSvgIcon('translate'), label);

    pill.addEventListener('mousedown', (event: MouseEvent): void => {
      event.preventDefault();
      event.stopPropagation();
    });

    pill.addEventListener('click', (event: MouseEvent): void => {
      event.preventDefault();
      event.stopPropagation();
      this.removeTriggerPill();
      onTrigger();
    });

    this.triggerPill = pill;
    shadow.append(pill);
    this.positionElement(pill, anchorRect, 8);
  }

  public startLookup(
    word: string,
    targetLanguage: TargetLanguageCode,
    isSaved: boolean,
    anchorRect: DOMRect,
    contextSentence?: string,
  ): void {
    this.removeTriggerPill();
    this.stopDragging();
    this.hasBeenDragged = false;
    const card = this.ensureCard(anchorRect);
    card.replaceChildren();

    this.isPhraseMode = false;
    this.currentTargetLanguage = targetLanguage;
    this.currentResult = {
      word,
      meanings: [],
      dictionaryFound: false,
    };
    this.dictionaryDone = false;
    this.translationDone = targetLanguage === 'none';

    const header = this.buildWordHeader(word, isSaved);

    const translationSlot = document.createElement('div');
    if (targetLanguage === 'none') {
      translationSlot.className = 'taplex-hidden';
    } else {
      const box = document.createElement('div');
      box.className = 'taplex-translation-box';
      box.append(this.createLoadingRow(`Translating to ${getLanguageLabel(targetLanguage)}…`));
      translationSlot.append(box);
    }
    this.translationSlot = translationSlot;

    const contextSlot = this.buildContextSlot(word, contextSentence, targetLanguage);
    this.contextSlot = contextSlot;

    const dictionarySlot = document.createElement('div');
    dictionarySlot.append(this.createLoadingRow('Loading definition…'));
    this.dictionarySlot = dictionarySlot;

    const errorSlot = document.createElement('div');
    errorSlot.className = 'taplex-hidden';
    this.errorSlot = errorSlot;

    card.append(header, translationSlot, contextSlot, dictionarySlot, errorSlot, this.buildFooter());
    this.positionElement(card, anchorRect, VERTICAL_GAP);
  }

  public startPhraseTranslation(
    phrase: string,
    targetLanguage: TargetLanguageCode,
    isSaved: boolean,
    anchorRect: DOMRect,
  ): void {
    this.removeTriggerPill();
    this.stopDragging();
    this.hasBeenDragged = false;
    const card = this.ensureCard(anchorRect);
    card.replaceChildren();

    this.isPhraseMode = true;
    this.currentTargetLanguage = targetLanguage;
    this.wordEl = null;
    this.phoneticEl = null;
    this.contextSlot = null;
    this.currentResult = {
      word: phrase,
      meanings: [],
      dictionaryFound: false,
    };
    this.dictionaryDone = true;
    this.translationDone = targetLanguage === 'none';

    const header = this.buildPhraseHeader(isSaved);

    const sourceBlock = document.createElement('p');
    sourceBlock.className = 'taplex-phrase-source';
    sourceBlock.textContent = phrase;

    const translationSlot = document.createElement('div');
    if (targetLanguage === 'none') {
      const note = document.createElement('p');
      note.className = 'taplex-muted';
      note.textContent = 'Translation is set to English only. Pick a language in TapLex settings.';
      translationSlot.append(note);
    } else {
      const box = document.createElement('div');
      box.className = 'taplex-translation-box';
      box.append(this.createLoadingRow(`Translating to ${getLanguageLabel(targetLanguage)}…`));
      translationSlot.append(box);
    }
    this.translationSlot = translationSlot;

    const dictionarySlot = document.createElement('div');
    dictionarySlot.className = 'taplex-hidden';
    this.dictionarySlot = dictionarySlot;

    const errorSlot = document.createElement('div');
    errorSlot.className = 'taplex-hidden';
    this.errorSlot = errorSlot;

    card.append(header, sourceBlock, translationSlot, dictionarySlot, errorSlot, this.buildFooter());
    this.positionElement(card, anchorRect, VERTICAL_GAP);
  }

  public updateTranslation(translation: TranslationData | null): void {
    if (!this.card || !this.translationSlot || !this.currentResult) {
      return;
    }

    this.translationDone = true;
    this.currentResult.translation = translation ?? undefined;
    this.translationSlot.replaceChildren();

    if (translation) {
      this.translationSlot.classList.remove('taplex-hidden');

      const translationBox = document.createElement('div');
      translationBox.className = 'taplex-translation-box';

      const langLabel = document.createElement('div');
      langLabel.className = 'taplex-translation-label';
      langLabel.textContent = getLanguageLabel(translation.targetLanguage);

      const translatedText = document.createElement('div');
      translatedText.className = 'taplex-translation-text';
      translatedText.textContent = translation.text;

      translationBox.append(langLabel, translatedText);

      if (translation.alternatives && translation.alternatives.length > 0) {
        const altRow = document.createElement('div');
        altRow.className = 'taplex-alt-row';

        const altLabel = document.createElement('span');
        altLabel.className = 'taplex-alt-label';
        altLabel.textContent = 'Also:';
        altRow.append(altLabel);

        const allOptions = [translation.text, ...translation.alternatives];
        for (const alt of translation.alternatives) {
          const chip = document.createElement('button');
          chip.type = 'button';
          chip.className = 'taplex-alt-chip';
          chip.title = 'Use this translation';
          chip.textContent = alt;
          chip.addEventListener('click', (): void => {
            const nextAlts = allOptions.filter((option: string): boolean => option !== alt);
            this.updateTranslation({
              ...translation,
              text: alt,
              alternatives: nextAlts.length > 0 ? nextAlts : undefined,
            });
          });
          altRow.append(chip);
        }

        translationBox.append(altRow);
      }

      this.translationSlot.append(translationBox);

      if (this.copyBtn) {
        this.copyBtn.classList.remove('taplex-hidden');
      }
    } else {
      this.translationSlot.classList.add('taplex-hidden');
    }

    this.syncFinalState();
    this.reposition();
  }

  public updateDictionary(dictionary: DictionaryData | null): void {
    if (!this.card || !this.dictionarySlot || !this.currentResult || this.isPhraseMode) {
      return;
    }

    this.dictionaryDone = true;
    this.dictionarySlot.replaceChildren();

    if (dictionary && dictionary.meanings.length > 0) {
      this.currentResult.word = dictionary.word;
      this.currentResult.phonetic = dictionary.phonetic;
      this.currentResult.audioUrl = dictionary.audioUrl;
      this.currentResult.meanings = dictionary.meanings;
      this.currentResult.dictionaryFound = true;

      if (this.wordEl) {
        this.wordEl.textContent = dictionary.word;
      }
      if (this.phoneticEl) {
        if (dictionary.phonetic) {
          this.phoneticEl.textContent = dictionary.phonetic;
          this.phoneticEl.classList.remove('taplex-hidden');
        } else {
          this.phoneticEl.classList.add('taplex-hidden');
        }
      }

      this.dictionarySlot.classList.remove('taplex-hidden');
      this.dictionarySlot.append(this.buildMeaningsSection(dictionary.meanings));
    } else {
      this.currentResult.dictionaryFound = false;
      this.dictionarySlot.classList.add('taplex-hidden');
    }

    this.syncFinalState();
    this.reposition();
  }

  public hide(): void {
    this.stopDragging();
    this.removeTriggerPill();
    if (this.card) {
      this.card.remove();
      this.card = null;
    }
    this.wordEl = null;
    this.phoneticEl = null;
    this.copyBtn = null;
    this.translationSlot = null;
    this.contextSlot = null;
    this.dictionarySlot = null;
    this.errorSlot = null;
    this.currentResult = null;
    this.currentAnchorRect = null;
    this.isPhraseMode = false;
    this.hasBeenDragged = false;
  }

  private removeTriggerPill(): void {
    if (this.triggerPill) {
      this.triggerPill.remove();
      this.triggerPill = null;
    }
  }

  private syncFinalState(): void {
    if (!this.currentResult || !this.dictionarySlot || !this.errorSlot) {
      return;
    }

    const hasDictionary = this.currentResult.dictionaryFound;
    const hasTranslation = Boolean(this.currentResult.translation);

    if (!this.isPhraseMode && this.dictionaryDone && !hasDictionary && hasTranslation) {
      this.dictionarySlot.replaceChildren();
      this.dictionarySlot.classList.remove('taplex-hidden');
      const note = document.createElement('p');
      note.className = 'taplex-muted';
      note.textContent = 'No English dictionary entry found for this form.';
      this.dictionarySlot.append(note);
    }

    if (this.dictionaryDone && this.translationDone && !hasDictionary && !hasTranslation) {
      this.errorSlot.replaceChildren();
      this.errorSlot.classList.remove('taplex-hidden');
      const errorBox = document.createElement('div');
      errorBox.className = 'taplex-error';
      errorBox.textContent = this.isPhraseMode
        ? 'Could not translate this phrase right now. Please try again.'
        : `No definition or translation found for "${this.currentResult.word}".`;
      this.errorSlot.append(errorBox);
    } else {
      this.errorSlot.classList.add('taplex-hidden');
    }
  }

  private createLoadingRow(text: string): HTMLDivElement {
    const row = document.createElement('div');
    row.className = 'taplex-loading';

    const spinner = document.createElement('div');
    spinner.className = 'taplex-spinner';

    const label = document.createElement('span');
    label.textContent = text;

    row.append(spinner, label);
    return row;
  }

  private ensureShadowRoot(): ShadowRoot {
    if (!this.host || !this.shadowRoot) {
      const existing = document.getElementById(TOOLTIP_HOST_ID);
      if (existing) {
        existing.remove();
      }
      this.host = document.createElement('div');
      this.host.id = TOOLTIP_HOST_ID;
      this.shadowRoot = this.host.attachShadow({ mode: 'open' });

      const styleEl = document.createElement('style');
      styleEl.textContent = TOOLTIP_STYLES;
      this.shadowRoot.append(styleEl);

      document.documentElement.append(this.host);
    }

    return this.shadowRoot;
  }

  private ensureCard(anchorRect: DOMRect): HTMLDivElement {
    this.currentAnchorRect = anchorRect;
    const shadow = this.ensureShadowRoot();

    if (!this.card) {
      this.card = document.createElement('div');
      this.card.className = 'taplex-card';
      this.card.setAttribute('role', 'dialog');
      this.card.setAttribute('aria-label', 'TapLex lookup');
      shadow.append(this.card);
    }

    return this.card;
  }

  private buildWordHeader(word: string, initiallySaved: boolean): HTMLDivElement {
    const header = document.createElement('div');
    header.className = 'taplex-header';

    const wordGroup = document.createElement('div');
    wordGroup.className = 'taplex-word-group';

    const wordEl = document.createElement('h3');
    wordEl.className = 'taplex-word';
    wordEl.textContent = word;
    this.wordEl = wordEl;

    const phoneticEl = document.createElement('div');
    phoneticEl.className = 'taplex-phonetic taplex-hidden';
    this.phoneticEl = phoneticEl;

    wordGroup.append(wordEl, phoneticEl);

    const actions = document.createElement('div');
    actions.className = 'taplex-actions';

    this.copyBtn = null;
    actions.append(
      this.createAudioButton(),
      this.createSaveButton(initiallySaved),
      this.createCloseButton(),
    );
    header.append(wordGroup, actions);
    this.attachDragHandle(header);
    return header;
  }

  private buildPhraseHeader(initiallySaved: boolean): HTMLDivElement {
    const header = document.createElement('div');
    header.className = 'taplex-header';

    const badge = document.createElement('span');
    badge.className = 'taplex-phrase-badge';
    badge.textContent = 'Phrase Translation';

    const actions = document.createElement('div');
    actions.className = 'taplex-actions';

    const copyBtn = this.createCopyButton();
    this.copyBtn = copyBtn;

    actions.append(
      this.createAudioButton(),
      copyBtn,
      this.createSaveButton(initiallySaved),
      this.createCloseButton(),
    );
    header.append(badge, actions);
    this.attachDragHandle(header);
    return header;
  }

  private buildFooter(): HTMLDivElement {
    const footer = document.createElement('div');
    footer.className = 'taplex-footer';

    const brand = document.createElement('span');
    brand.textContent = 'TapLex';

    const hint = document.createElement('span');
    hint.textContent = 'Press Esc to close';

    footer.append(brand, hint);
    return footer;
  }

  private createAudioButton(): HTMLButtonElement {
    const audioBtn = document.createElement('button');
    audioBtn.type = 'button';
    audioBtn.className = 'taplex-icon-btn';
    audioBtn.title = 'Listen to pronunciation';
    audioBtn.setAttribute('aria-label', 'Listen to pronunciation');
    audioBtn.append(this.createSvgIcon('audio'));
    audioBtn.addEventListener('click', (): void => {
      if (!this.currentResult) {
        return;
      }
      this.playPronunciation(this.currentResult.word, this.currentResult.audioUrl);
    });
    return audioBtn;
  }

  private createCopyButton(): HTMLButtonElement {
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'taplex-icon-btn taplex-hidden';
    copyBtn.title = 'Copy translation';
    copyBtn.setAttribute('aria-label', 'Copy translation');
    copyBtn.append(this.createSvgIcon('copy'));
    copyBtn.addEventListener('click', (): void => {
      const text = this.currentResult?.translation?.text;
      if (!text || !navigator.clipboard) {
        return;
      }
      void navigator.clipboard.writeText(text).then((): void => {
        copyBtn.classList.add('copied');
        copyBtn.replaceChildren(this.createSvgIcon('check'));
        copyBtn.title = 'Copied!';
        setTimeout((): void => {
          copyBtn.classList.remove('copied');
          copyBtn.replaceChildren(this.createSvgIcon('copy'));
          copyBtn.title = 'Copy translation';
        }, 1200);
      });
    });
    return copyBtn;
  }

  private createSaveButton(initiallySaved: boolean): HTMLButtonElement {
    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = initiallySaved ? 'taplex-icon-btn saved' : 'taplex-icon-btn';
    saveBtn.title = initiallySaved ? 'Remove from saved words' : 'Save';
    saveBtn.setAttribute('aria-label', saveBtn.title);
    saveBtn.append(this.createSvgIcon(initiallySaved ? 'star-filled' : 'star'));
    saveBtn.addEventListener('click', (): void => {
      if (!this.currentResult) {
        return;
      }
      void this.callbacks.onToggleSave(this.currentResult).then((nowSaved: boolean): void => {
        saveBtn.className = nowSaved ? 'taplex-icon-btn saved' : 'taplex-icon-btn';
        saveBtn.replaceChildren(this.createSvgIcon(nowSaved ? 'star-filled' : 'star'));
        saveBtn.title = nowSaved ? 'Remove from saved words' : 'Save';
        saveBtn.setAttribute('aria-label', saveBtn.title);
      });
    });
    return saveBtn;
  }

  private buildContextSlot(
    word: string,
    contextSentence: string | undefined,
    targetLanguage: TargetLanguageCode,
  ): HTMLDivElement {
    const slot = document.createElement('div');
    if (!contextSentence || targetLanguage === 'none') {
      slot.className = 'taplex-hidden';
      return slot;
    }

    slot.className = 'taplex-context-section';

    const triggerBtn = document.createElement('button');
    triggerBtn.type = 'button';
    triggerBtn.className = 'taplex-context-btn';
    const btnText = document.createElement('span');
    btnText.textContent = 'Translate sentence in context';
    triggerBtn.append(this.createSvgIcon('translate'), btnText);

    triggerBtn.addEventListener('click', (): void => {
      const box = document.createElement('div');
      box.className = 'taplex-context-box';

      const sourceP = this.buildHighlightedSentence(contextSentence, word);
      const loadingRow = this.createLoadingRow('Translating sentence…');
      box.append(sourceP, loadingRow);

      slot.replaceChildren(box);
      this.reposition();

      void this.callbacks.onTranslateText(contextSentence).then((res: TranslationData | null): void => {
        if (this.contextSlot !== slot) {
          return;
        }
        loadingRow.remove();
        const transP = document.createElement('p');
        if (res?.text) {
          transP.className = 'taplex-context-translation';
          transP.textContent = res.text;
        } else {
          transP.className = 'taplex-muted';
          transP.textContent = 'Could not translate sentence right now.';
        }
        box.append(transP);
        this.reposition();
      });
    });

    slot.append(triggerBtn);
    return slot;
  }

  private buildHighlightedSentence(sentence: string, word: string): HTMLParagraphElement {
    const p = document.createElement('p');
    p.className = 'taplex-context-sentence';

    const lowerSentence = sentence.toLowerCase();
    const lowerWord = word.toLowerCase();
    const matchIndex = lowerSentence.indexOf(lowerWord);

    if (matchIndex === -1) {
      p.textContent = `“${sentence}”`;
      return p;
    }

    const before = sentence.slice(0, matchIndex);
    const matched = sentence.slice(matchIndex, matchIndex + word.length);
    const after = sentence.slice(matchIndex + word.length);

    const strong = document.createElement('strong');
    strong.textContent = matched;

    p.append(document.createTextNode(`“${before}`), strong, document.createTextNode(`${after}”`));
    return p;
  }

  private buildMeaningsSection(meanings: WordMeaning[]): HTMLDivElement {
    const wrapper = document.createElement('div');
    const tabsRow = document.createElement('div');
    tabsRow.className = 'taplex-pos-tabs';

    const listEl = document.createElement('ul');
    listEl.className = 'taplex-definitions';

    const renderDefinitions = (meaning: WordMeaning): void => {
      listEl.replaceChildren();
      for (const item of meaning.definitions) {
        const li = document.createElement('li');
        li.className = 'taplex-def-item';

        const defP = document.createElement('p');
        defP.className = 'taplex-def-text';
        defP.textContent = item.definition;
        li.append(defP);

        if (item.example) {
          const exP = document.createElement('p');
          exP.className = 'taplex-example';
          exP.textContent = `“${item.example}”`;
          li.append(exP);
        }

        if (this.currentTargetLanguage !== 'none') {
          const translateDefBtn = document.createElement('button');
          translateDefBtn.type = 'button';
          translateDefBtn.className = 'taplex-def-translate-btn';
          translateDefBtn.textContent = 'Translate meaning';
          translateDefBtn.addEventListener('click', (): void => {
            translateDefBtn.disabled = true;
            translateDefBtn.textContent = 'Translating…';
            void this.callbacks
              .onTranslateText(item.definition)
              .then((res: TranslationData | null): void => {
                translateDefBtn.remove();
                const defTransP = document.createElement('p');
                if (res?.text) {
                  defTransP.className = 'taplex-def-translation';
                  defTransP.textContent = res.text;
                } else {
                  defTransP.className = 'taplex-muted';
                  defTransP.textContent = 'Translation unavailable.';
                }
                li.append(defTransP);
                this.reposition();
              });
          });
          li.append(translateDefBtn);
        }

        listEl.append(li);
      }

      this.reposition();
    };

    const tabButtons: HTMLButtonElement[] = [];
    meanings.forEach((meaning: WordMeaning, index: number): void => {
      const tabBtn = document.createElement('button');
      tabBtn.type = 'button';
      tabBtn.className = index === 0 ? 'taplex-pos-tab active' : 'taplex-pos-tab';
      tabBtn.textContent = meaning.partOfSpeech;
      tabBtn.addEventListener('click', (): void => {
        tabButtons.forEach((btn: HTMLButtonElement): void => btn.classList.remove('active'));
        tabBtn.classList.add('active');
        renderDefinitions(meaning);
      });
      tabButtons.push(tabBtn);
      tabsRow.append(tabBtn);
    });

    renderDefinitions(meanings[0]);
    wrapper.append(tabsRow, listEl);
    return wrapper;
  }

  private createCloseButton(): HTMLButtonElement {
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'taplex-icon-btn';
    closeBtn.title = 'Close';
    closeBtn.setAttribute('aria-label', 'Close');
    closeBtn.append(this.createSvgIcon('close'));
    closeBtn.addEventListener('click', (): void => {
      this.hide();
    });
    return closeBtn;
  }

  private createSvgIcon(kind: IconKind): SVGSVGElement {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 20 20');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.7');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');

    const addPath = (d: string, fill?: string): void => {
      const path = document.createElementNS(svgNS, 'path');
      path.setAttribute('d', d);
      if (fill) {
        path.setAttribute('fill', fill);
      }
      svg.append(path);
    };

    if (kind === 'audio') {
      addPath('M9.5 5.2L5.8 8.2H3.5v3.6h2.3l3.7 3V5.2z');
      addPath('M12.8 7.5a3.5 3.5 0 0 1 0 5');
      addPath('M15 5.5a6.2 6.2 0 0 1 0 9');
    } else if (kind === 'star' || kind === 'star-filled') {
      addPath(
        'M10 3.2l2.1 4.3 4.7.7-3.4 3.3.8 4.7L10 13.9l-4.2 2.3.8-4.7-3.4-3.3 4.7-.7L10 3.2z',
        kind === 'star-filled' ? 'currentColor' : undefined,
      );
    } else if (kind === 'copy') {
      addPath('M7.5 7.5h7.5v8.5H7.5z');
      addPath('M5 12.5H4.5A1.5 1.5 0 0 1 3 11V4.5A1.5 1.5 0 0 1 4.5 3H11a1.5 1.5 0 0 1 1.5 1.5V5');
    } else if (kind === 'check') {
      addPath('M4.5 10.5l3.5 3.5 7.5-8');
    } else if (kind === 'translate') {
      addPath('M3.5 5.5h8');
      addPath('M7.5 3.5v2');
      addPath('M5 5.5c.4 2.6 2 4.8 4.5 6');
      addPath('M9.8 5.5c-.5 2.5-2.1 4.7-4.8 6');
      addPath('M11 16.5l2.7-7 2.8 7');
      addPath('M11.9 14.3h3.7');
    } else {
      addPath('M5.5 5.5l9 9');
      addPath('M14.5 5.5l-9 9');
    }

    return svg;
  }

  private playPronunciation(text: string, audioUrl?: string): void {
    if (audioUrl) {
      const audio = new Audio(audioUrl);
      void audio.play().catch((): void => {
        this.speakFallback(text);
      });
      return;
    }
    this.speakFallback(text);
  }

  private speakFallback(text: string): void {
    if (typeof window.speechSynthesis === 'undefined') {
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    window.speechSynthesis.speak(utterance);
  }

  private attachDragHandle(header: HTMLDivElement): void {
    header.addEventListener('mousedown', (event: MouseEvent): void => {
      if (event.button !== 0 || !this.card) {
        return;
      }
      if (event.target instanceof Element && event.target.closest('button') !== null) {
        return;
      }

      event.preventDefault();
      this.stopDragging();

      const card = this.card;
      const startRect = card.getBoundingClientRect();
      const startX = event.clientX;
      const startY = event.clientY;
      const originLeft = startRect.left;
      const originTop = startRect.top;

      card.classList.add('dragging');

      const handleMouseMove = (moveEvent: MouseEvent): void => {
        const dx = moveEvent.clientX - startX;
        const dy = moveEvent.clientY - startY;
        const cardRect = card.getBoundingClientRect();

        const maxLeft = Math.max(VIEWPORT_MARGIN, window.innerWidth - cardRect.width - VIEWPORT_MARGIN);
        const maxTop = Math.max(VIEWPORT_MARGIN, window.innerHeight - cardRect.height - VIEWPORT_MARGIN);

        const nextLeft = Math.max(VIEWPORT_MARGIN, Math.min(originLeft + dx, maxLeft));
        const nextTop = Math.max(VIEWPORT_MARGIN, Math.min(originTop + dy, maxTop));

        card.style.left = `${Math.round(nextLeft)}px`;
        card.style.top = `${Math.round(nextTop)}px`;
        this.hasBeenDragged = true;
      };

      const handleMouseUp = (): void => {
        this.stopDragging();
      };

      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
      window.addEventListener('blur', handleMouseUp);

      this.cleanupDragListeners = (): void => {
        card.classList.remove('dragging');
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);
        window.removeEventListener('blur', handleMouseUp);
      };
    });
  }

  private stopDragging(): void {
    if (this.cleanupDragListeners) {
      this.cleanupDragListeners();
      this.cleanupDragListeners = null;
    }
  }

  private reposition(): void {
    if (!this.card) {
      return;
    }
    if (this.hasBeenDragged) {
      this.clampCardToViewport(this.card);
      return;
    }
    if (this.currentAnchorRect) {
      this.positionElement(this.card, this.currentAnchorRect, VERTICAL_GAP);
    }
  }

  private clampCardToViewport(card: HTMLDivElement): void {
    const rect = card.getBoundingClientRect();
    const maxLeft = Math.max(VIEWPORT_MARGIN, window.innerWidth - rect.width - VIEWPORT_MARGIN);
    const maxTop = Math.max(VIEWPORT_MARGIN, window.innerHeight - rect.height - VIEWPORT_MARGIN);
    const left = Math.max(VIEWPORT_MARGIN, Math.min(rect.left, maxLeft));
    const top = Math.max(VIEWPORT_MARGIN, Math.min(rect.top, maxTop));
    card.style.left = `${Math.round(left)}px`;
    card.style.top = `${Math.round(top)}px`;
  }

  private positionElement(element: HTMLElement, anchorRect: DOMRect, gap: number): void {
    const elRect = element.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    let left = anchorRect.left + anchorRect.width / 2 - elRect.width / 2;
    left = Math.max(
      VIEWPORT_MARGIN,
      Math.min(left, viewportWidth - elRect.width - VIEWPORT_MARGIN),
    );

    const spaceBelow = viewportHeight - anchorRect.bottom;
    const fitsBelow = spaceBelow >= elRect.height + gap + VIEWPORT_MARGIN;

    let top = fitsBelow
      ? anchorRect.bottom + gap
      : anchorRect.top - elRect.height - gap;

    top = Math.max(
      VIEWPORT_MARGIN,
      Math.min(top, viewportHeight - elRect.height - VIEWPORT_MARGIN),
    );

    element.style.left = `${Math.round(left)}px`;
    element.style.top = `${Math.round(top)}px`;
  }
}
