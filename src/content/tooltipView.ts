import { CardDragger } from '@/content/card/cardDragger';
import { buildHighlightedSentence } from '@/content/card/contextSentence';
import { buildMeaningsSection } from '@/content/card/dictionarySection';
import {
  createCopyButton,
  createIconButton,
  createSaveButton,
} from '@/content/card/headerButtons';
import { createSvgIcon } from '@/content/card/icons';
import { keepInViewport, placeCard, placeNear } from '@/content/card/position';
import { playPronunciation } from '@/content/card/pronunciation';
import {
  createErrorRow,
  createLoadingRow,
  createNote,
  describeError,
} from '@/content/card/statusRows';
import tooltipStyles from '@/content/tooltip.css?raw';
import tokenStyles from '@/styles/tokens.css?raw';
import {
  getLanguageLabel,
  type DictionaryData,
  type LookupErrorCode,
  type RuntimeResponse,
  type TargetLanguageCode,
  type ThemePreference,
  type TranslationData,
  type WordLookupResult,
} from '@/types';
import { createButton, createElement } from '@/ui/dom';

export interface TooltipCallbacks {
  onToggleSave: (result: WordLookupResult) => Promise<boolean>;
  onTranslateText: (
    text: string,
    targetLanguage: TargetLanguageCode,
  ) => Promise<RuntimeResponse<TranslationData | null>>;
  onChooseTranslation: (word: string, translation: string) => void;
}

export interface WordCardOptions {
  word: string;
  /** Null when translation is turned off. */
  targetLanguage: TargetLanguageCode | null;
  isSaved: boolean;
  anchorRect: DOMRect;
  contextSentence?: string;
  /** The whole word on the page, when only part of it was highlighted. */
  fullWord?: string;
  onLookUpFullWord?: () => void;
}

const TOOLTIP_HOST_ID = 'taplex-tooltip-host';

export class TooltipView {
  private readonly callbacks: TooltipCallbacks;
  private readonly dragger = new CardDragger();
  private host: HTMLDivElement | null = null;
  private shadowRoot: ShadowRoot | null = null;
  private triggerPill: HTMLButtonElement | null = null;
  private card: HTMLDivElement | null = null;
  private currentAnchorRect: DOMRect | null = null;
  private theme: ThemePreference = 'system';

  private phoneticEl: HTMLDivElement | null = null;
  private copyBtn: HTMLButtonElement | null = null;
  private bodyEl: HTMLDivElement | null = null;
  private translationSlot: HTMLDivElement | null = null;
  private dictionarySlot: HTMLDivElement | null = null;

  private currentResult: WordLookupResult | null = null;
  /** Null when translation is turned off. */
  private currentTargetLanguage: TargetLanguageCode | null = null;

  public constructor(callbacks: TooltipCallbacks) {
    this.callbacks = callbacks;
  }

  public setTheme(theme: ThemePreference): void {
    this.theme = theme;
    this.applyTheme();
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

    const pill = createButton('taplex-trigger-pill', '', (event: MouseEvent): void => {
      event.preventDefault();
      event.stopPropagation();
      this.removeTriggerPill();
      onTrigger();
    });
    pill.setAttribute('aria-label', 'Translate selected phrase with TapLex');
    pill.append(createSvgIcon('translate'), createElement('span', '', 'Translate'));

    pill.addEventListener('mousedown', (event: MouseEvent): void => {
      event.preventDefault();
      event.stopPropagation();
    });

    this.triggerPill = pill;
    shadow.append(pill);
    placeNear(pill, anchorRect, 8);
  }

  public startLookup({
    word,
    targetLanguage,
    isSaved,
    anchorRect,
    contextSentence,
    fullWord,
    onLookUpFullWord,
  }: WordCardOptions): void {
    const { card, result } = this.openCard(word, targetLanguage, anchorRect);
    card.classList.remove('phrase');

    const header = this.buildWordHeader(card, result, isSaved);
    const body = createElement('div', 'taplex-body');
    this.bodyEl = body;

    if (targetLanguage) {
      this.translationSlot = createElement('div');
      body.append(this.translationSlot);
      this.showTranslationLoading();
    }

    const actions = createElement('div', 'taplex-word-actions');
    if (fullWord && onLookUpFullWord) {
      actions.append(
        createButton('taplex-text-btn', `Look up “${fullWord}” instead`, onLookUpFullWord),
      );
    }
    if (targetLanguage && contextSentence) {
      actions.append(this.buildContextSection(fullWord ?? word, contextSentence));
    }
    if (actions.hasChildNodes()) {
      body.append(actions);
    }

    this.dictionarySlot = createElement('div', 'taplex-dictionary');
    body.append(this.dictionarySlot);
    this.showDictionaryLoading();

    card.replaceChildren(header, body);
    placeCard(card, anchorRect);
  }

  public startPhraseTranslation(
    phrase: string,
    targetLanguage: TargetLanguageCode,
    isSaved: boolean,
    anchorRect: DOMRect,
  ): void {
    const { card, result } = this.openCard(phrase, targetLanguage, anchorRect);
    card.classList.add('phrase');

    const header = this.buildPhraseHeader(card, result, isSaved);
    const body = createElement('div', 'taplex-body');
    this.bodyEl = body;

    this.translationSlot = createElement('div');
    body.append(createElement('p', 'taplex-phrase-source', phrase), this.translationSlot);

    this.showTranslationLoading();

    card.replaceChildren(header, body);
    placeCard(card, anchorRect);
  }

  public updateTranslation(translation: TranslationData | null): void {
    if (!this.translationSlot || !this.currentResult || !this.currentTargetLanguage) {
      return;
    }

    this.currentResult.translation = translation ?? undefined;

    if (!translation) {
      this.translationSlot.replaceChildren(
        createNote(`No ${getLanguageLabel(this.currentTargetLanguage)} translation found.`),
      );
      this.reposition();
      return;
    }

    const translatedText = createElement('div', 'taplex-translation-text', translation.text);
    translatedText.lang = translation.targetLanguage;
    this.translationSlot.replaceChildren(translatedText);

    if (translation.alternatives && translation.alternatives.length > 0) {
      this.translationSlot.append(this.buildAlternatives(translation, translation.alternatives));
    }

    this.copyBtn?.classList.remove('taplex-hidden');
    this.reposition();
  }

  public failTranslation(code: LookupErrorCode | undefined, retry: () => void): void {
    if (code === 'context-invalidated') {
      this.showStaleNotice();
      return;
    }
    this.translationSlot?.replaceChildren(
      createErrorRow(describeError(code, 'translation service'), 'Retry', (): void => {
        this.showTranslationLoading();
        retry();
      }),
    );
    this.reposition();
  }

  public updateDictionary(dictionary: DictionaryData | null): void {
    if (!this.dictionarySlot || !this.currentResult) {
      return;
    }

    if (!dictionary || dictionary.meanings.length === 0) {
      this.dictionarySlot.replaceChildren(
        createNote(`No dictionary entry for “${this.currentResult.word}”.`),
      );
      this.reposition();
      return;
    }

    this.currentResult.phonetic = dictionary.phonetic;
    this.currentResult.audioUrl = dictionary.audioUrl;
    this.currentResult.meanings = dictionary.meanings;

    if (this.phoneticEl && dictionary.phonetic) {
      this.phoneticEl.textContent = dictionary.phonetic;
      this.phoneticEl.classList.remove('taplex-hidden');
    }

    this.dictionarySlot.replaceChildren(
      buildMeaningsSection(dictionary.meanings, {
        translateInto: this.currentTargetLanguage
          ? (container: HTMLElement, text: string): void => void this.translateInto(container, text)
          : null,
        onResize: (): void => this.reposition(),
      }),
    );
    this.reposition();
  }

  public failDictionary(code: LookupErrorCode | undefined, retry: () => void): void {
    if (code === 'context-invalidated') {
      this.showStaleNotice();
      return;
    }
    this.dictionarySlot?.replaceChildren(
      createErrorRow(describeError(code, 'dictionary'), 'Retry', (): void => {
        this.showDictionaryLoading();
        retry();
      }),
    );
    this.reposition();
  }

  public showSaveError(): void {
    this.bodyEl?.querySelector('.taplex-save-error')?.remove();
    const row = createErrorRow("Couldn't update your saved words. Try again.", 'Dismiss', (): void => {
      row.remove();
      this.reposition();
    });
    row.classList.add('taplex-save-error');
    this.bodyEl?.prepend(row);
    this.reposition();
  }

  /** Shown when the extension was updated while this page was open, so nothing can load anymore. */
  public showStaleNotice(): void {
    if (!this.bodyEl) {
      return;
    }
    this.translationSlot = null;
    this.dictionarySlot = null;
    this.bodyEl.replaceChildren(
      createErrorRow(
        'TapLex was updated. Refresh this page to keep using it.',
        'Refresh',
        (): void => window.location.reload(),
      ),
    );
    this.reposition();
  }

  public hide(): void {
    this.removeTriggerPill();
    if (this.card) {
      this.card.remove();
      this.card = null;
    }
    this.resetCardState();
    this.currentResult = null;
    this.currentAnchorRect = null;
  }

  private resetCardState(): void {
    this.phoneticEl = null;
    this.copyBtn = null;
    this.bodyEl = null;
    this.translationSlot = null;
    this.dictionarySlot = null;
    this.dragger.reset();
  }

  private removeTriggerPill(): void {
    if (this.triggerPill) {
      this.triggerPill.remove();
      this.triggerPill = null;
    }
  }

  private applyTheme(): void {
    // Inline and !important, so page styles aimed at every element can't override it.
    this.host?.style.setProperty(
      'color-scheme',
      this.theme === 'system' ? 'light dark' : this.theme,
      'important',
    );
  }

  private openCard(
    text: string,
    targetLanguage: TargetLanguageCode | null,
    anchorRect: DOMRect,
  ): { card: HTMLDivElement; result: WordLookupResult } {
    this.removeTriggerPill();
    this.resetCardState();
    this.currentTargetLanguage = targetLanguage;
    const result: WordLookupResult = { word: text, meanings: [] };
    this.currentResult = result;
    return { card: this.ensureCard(anchorRect), result };
  }

  private showTranslationLoading(): void {
    if (!this.translationSlot || !this.currentTargetLanguage) {
      return;
    }
    const label = getLanguageLabel(this.currentTargetLanguage);
    this.translationSlot.replaceChildren(createLoadingRow(`Translating to ${label}…`));
    this.reposition();
  }

  private showDictionaryLoading(): void {
    this.dictionarySlot?.replaceChildren(createLoadingRow('Loading definition…'));
    this.reposition();
  }

  private buildAlternatives(translation: TranslationData, alternatives: string[]): HTMLDivElement {
    const row = createElement('div', 'taplex-alt-row');
    row.append(createElement('span', 'taplex-alt-label', 'Or'));

    const allOptions = [translation.text, ...alternatives];
    for (const alternative of alternatives) {
      const chip = createButton('taplex-alt-chip', alternative, (): void => {
        this.updateTranslation({
          ...translation,
          text: alternative,
          alternatives: allOptions.filter((option: string): boolean => option !== alternative),
        });
        if (this.currentResult) {
          this.callbacks.onChooseTranslation(this.currentResult.word, alternative);
        }
      });
      chip.lang = translation.targetLanguage;
      chip.title = 'Use this translation';
      row.append(chip);
    }
    return row;
  }

  private async translateInto(container: HTMLElement, text: string): Promise<void> {
    if (!this.currentTargetLanguage) {
      return;
    }
    container.replaceChildren(createLoadingRow('Translating…'));
    this.reposition();

    const response = await this.callbacks.onTranslateText(text, this.currentTargetLanguage);
    if (!container.isConnected) {
      return;
    }

    if (!response.ok && response.code === 'context-invalidated') {
      this.showStaleNotice();
      return;
    }

    if (!response.ok) {
      container.replaceChildren(
        createErrorRow(
          describeError(response.code, 'translation service'),
          'Retry',
          (): void => void this.translateInto(container, text),
        ),
      );
    } else if (response.data) {
      const translated = createElement('p', 'taplex-inline-translation', response.data.text);
      translated.lang = response.data.targetLanguage;
      container.replaceChildren(translated);
    } else {
      container.replaceChildren(createNote('No translation found.'));
    }
    this.reposition();
  }

  private ensureShadowRoot(): ShadowRoot {
    if (!this.host || !this.shadowRoot) {
      document.getElementById(TOOLTIP_HOST_ID)?.remove();
      this.host = createElement('div');
      this.host.id = TOOLTIP_HOST_ID;
      this.shadowRoot = this.host.attachShadow({ mode: 'open' });
      this.shadowRoot.append(createElement('style', '', `${tokenStyles}\n${tooltipStyles}`));
      document.documentElement.append(this.host);
      this.applyTheme();
    }

    return this.shadowRoot;
  }

  private ensureCard(anchorRect: DOMRect): HTMLDivElement {
    this.currentAnchorRect = anchorRect;
    const shadow = this.ensureShadowRoot();

    if (!this.card) {
      this.card = createElement('div', 'taplex-card');
      this.card.setAttribute('role', 'dialog');
      this.card.setAttribute('aria-label', 'TapLex lookup');
      shadow.append(this.card);
    }

    return this.card;
  }

  private buildWordHeader(
    card: HTMLElement,
    result: WordLookupResult,
    initiallySaved: boolean,
  ): HTMLDivElement {
    const header = createElement('div', 'taplex-header');
    this.phoneticEl = createElement('div', 'taplex-phonetic taplex-hidden');

    const wordGroup = createElement('div', 'taplex-word-group');
    wordGroup.append(createElement('h3', 'taplex-word', result.word), this.phoneticEl);

    const actions = createElement('div', 'taplex-actions');
    actions.append(
      this.createAudioButton(),
      this.createSaveButton(header, result, initiallySaved),
      this.createCloseButton(),
    );
    header.append(wordGroup, actions);
    this.dragger.attach(header, card);
    return header;
  }

  private buildPhraseHeader(
    card: HTMLElement,
    result: WordLookupResult,
    initiallySaved: boolean,
  ): HTMLDivElement {
    const header = createElement('div', 'taplex-header');
    const actions = createElement('div', 'taplex-actions');
    const copyBtn = createCopyButton((): string | undefined => result.translation?.text);
    copyBtn.classList.add('taplex-hidden');
    this.copyBtn = copyBtn;

    actions.append(
      this.createAudioButton(),
      copyBtn,
      this.createSaveButton(header, result, initiallySaved),
      this.createCloseButton(),
    );
    header.append(createElement('h3', 'taplex-word', 'Phrase'), actions);
    this.dragger.attach(header, card);
    return header;
  }

  private createAudioButton(): HTMLButtonElement {
    return createIconButton('audio', 'Listen to pronunciation', (): void => {
      if (this.currentResult) {
        playPronunciation(this.currentResult.word, this.currentResult.audioUrl);
      }
    });
  }

  private createSaveButton(
    header: HTMLElement,
    result: WordLookupResult,
    initiallySaved: boolean,
  ): HTMLButtonElement {
    return createSaveButton(
      header,
      initiallySaved,
      (): Promise<boolean> => this.callbacks.onToggleSave(result),
    );
  }

  private createCloseButton(): HTMLButtonElement {
    return createIconButton('close', 'Close (Esc)', (): void => this.hide());
  }

  private buildContextSection(word: string, contextSentence: string): HTMLDivElement {
    const section = createElement('div');
    const triggerBtn = createButton('taplex-text-btn', '', (): void => {
      const box = createElement('div', 'taplex-context-box');
      const output = createElement('div');
      box.append(buildHighlightedSentence(contextSentence, word), output);
      section.replaceChildren(box);
      void this.translateInto(output, contextSentence);
    });
    triggerBtn.append(
      createSvgIcon('translate'),
      createElement('span', '', 'Translate the whole sentence'),
    );
    section.append(triggerBtn);
    return section;
  }

  private reposition(): void {
    if (!this.card) {
      return;
    }
    if (this.dragger.hasMoved) {
      keepInViewport(this.card);
    } else if (this.currentAnchorRect) {
      placeCard(this.card, this.currentAnchorRect);
    }
  }
}
