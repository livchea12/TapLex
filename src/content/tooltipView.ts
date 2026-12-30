import tooltipStyles from '@/content/tooltip.css?raw';
import tokenStyles from '@/styles/tokens.css?raw';
import {
  getLanguageLabel,
  straightenApostrophes,
  type DictionaryData,
  type LookupErrorCode,
  type RuntimeResponse,
  type TargetLanguageCode,
  type ThemePreference,
  type TranslationData,
  type WordDefinition,
  type WordLookupResult,
  type WordMeaning,
} from '@/types';

export interface TooltipCallbacks {
  onToggleSave: (result: WordLookupResult) => Promise<boolean>;
  onTranslateText: (text: string) => Promise<RuntimeResponse<TranslationData | null>>;
  /** The reader picked one of the alternative translations. */
  onChooseTranslation: (word: string, translation: string) => void;
}

const TOOLTIP_HOST_ID = 'taplex-tooltip-host';
const VIEWPORT_MARGIN = 12;
const VERTICAL_GAP = 10;

type IconKind = 'audio' | 'star' | 'close' | 'copy' | 'check' | 'translate';

type LookupSource = 'dictionary' | 'translation service';

function describeError(code: LookupErrorCode | undefined, source: LookupSource): string {
  switch (code) {
    case 'timeout':
      return `The ${source} took too long to respond.`;
    case 'rate-limited':
      return `Too many requests to the ${source}. Wait a minute, then retry.`;
    case 'network':
      return `Can't reach the ${source}. Check your connection.`;
    default:
      return `The ${source} isn't working right now.`;
  }
}

export class TooltipView {
  private readonly callbacks: TooltipCallbacks;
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
  private currentTargetLanguage: TargetLanguageCode = 'km';
  private hasBeenDragged = false;
  private cleanupDragListeners: (() => void) | null = null;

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
    const card = this.openCard(word, targetLanguage, anchorRect);
    card.classList.remove('phrase');

    const header = this.buildWordHeader(word, isSaved);
    const body = this.buildBody();
    this.bodyEl = body;

    if (targetLanguage !== 'none') {
      this.translationSlot = document.createElement('div');
      body.append(this.translationSlot);
      this.showTranslationLoading();

      if (contextSentence) {
        body.append(this.buildContextSection(word, contextSentence));
      }
    }

    this.dictionarySlot = document.createElement('div');
    this.dictionarySlot.className = 'taplex-dictionary';
    body.append(this.dictionarySlot);
    this.showDictionaryLoading();

    card.replaceChildren(header, body);
    this.positionElement(card, anchorRect, VERTICAL_GAP);
  }

  public startPhraseTranslation(
    phrase: string,
    targetLanguage: TargetLanguageCode,
    isSaved: boolean,
    anchorRect: DOMRect,
  ): void {
    const card = this.openCard(phrase, targetLanguage, anchorRect);
    card.classList.add('phrase');

    const header = this.buildPhraseHeader(isSaved);
    const body = this.buildBody();
    this.bodyEl = body;

    const sourceBlock = document.createElement('p');
    sourceBlock.className = 'taplex-phrase-source';
    sourceBlock.textContent = phrase;

    this.translationSlot = document.createElement('div');
    body.append(sourceBlock, this.translationSlot);

    if (targetLanguage === 'none') {
      this.translationSlot.append(
        this.createNote('Translation is off. Pick a language in TapLex settings.'),
      );
    } else {
      this.showTranslationLoading();
    }

    card.replaceChildren(header, body);
    this.positionElement(card, anchorRect, VERTICAL_GAP);
  }

  public updateTranslation(translation: TranslationData | null): void {
    if (!this.translationSlot || !this.currentResult) {
      return;
    }

    this.currentResult.translation = translation ?? undefined;

    if (!translation) {
      this.translationSlot.replaceChildren(
        this.createNote(`No ${getLanguageLabel(this.currentTargetLanguage)} translation found.`),
      );
      this.reposition();
      return;
    }

    const translatedText = document.createElement('div');
    translatedText.className = 'taplex-translation-text';
    translatedText.lang = translation.targetLanguage;
    translatedText.textContent = translation.text;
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
      this.createErrorRow(describeError(code, 'translation service'), 'Retry', (): void => {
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
        this.createNote(`No dictionary entry for “${this.currentResult.word}”.`),
      );
      this.reposition();
      return;
    }

    this.currentResult.phonetic = dictionary.phonetic;
    this.currentResult.audioUrl = dictionary.audioUrl;
    this.currentResult.meanings = dictionary.meanings;
    this.currentResult.dictionaryFound = true;

    if (this.phoneticEl && dictionary.phonetic) {
      this.phoneticEl.textContent = dictionary.phonetic;
      this.phoneticEl.classList.remove('taplex-hidden');
    }

    this.dictionarySlot.replaceChildren(this.buildMeaningsSection(dictionary.meanings));
    this.reposition();
  }

  public failDictionary(code: LookupErrorCode | undefined, retry: () => void): void {
    if (code === 'context-invalidated') {
      this.showStaleNotice();
      return;
    }
    this.dictionarySlot?.replaceChildren(
      this.createErrorRow(describeError(code, 'dictionary'), 'Retry', (): void => {
        this.showDictionaryLoading();
        retry();
      }),
    );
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
      this.createErrorRow(
        'TapLex was updated. Refresh this page to keep using it.',
        'Refresh',
        (): void => window.location.reload(),
      ),
    );
    this.reposition();
  }

  public hide(): void {
    this.stopDragging();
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
    this.hasBeenDragged = false;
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
    targetLanguage: TargetLanguageCode,
    anchorRect: DOMRect,
  ): HTMLDivElement {
    this.removeTriggerPill();
    this.stopDragging();
    this.resetCardState();
    this.currentTargetLanguage = targetLanguage;
    this.currentResult = { word: text, meanings: [], dictionaryFound: false };
    return this.ensureCard(anchorRect);
  }

  private buildBody(): HTMLDivElement {
    const body = document.createElement('div');
    body.className = 'taplex-body';
    return body;
  }

  private showTranslationLoading(): void {
    const label = getLanguageLabel(this.currentTargetLanguage);
    this.translationSlot?.replaceChildren(this.createLoadingRow(`Translating to ${label}…`));
    this.reposition();
  }

  private showDictionaryLoading(): void {
    this.dictionarySlot?.replaceChildren(this.createLoadingRow('Loading definition…'));
    this.reposition();
  }

  private buildAlternatives(translation: TranslationData, alternatives: string[]): HTMLDivElement {
    const row = document.createElement('div');
    row.className = 'taplex-alt-row';

    const label = document.createElement('span');
    label.className = 'taplex-alt-label';
    label.textContent = 'Or';
    row.append(label);

    const allOptions = [translation.text, ...alternatives];
    for (const alternative of alternatives) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'taplex-alt-chip';
      chip.lang = translation.targetLanguage;
      chip.title = 'Use this translation';
      chip.textContent = alternative;
      chip.addEventListener('click', (): void => {
        this.updateTranslation({
          ...translation,
          text: alternative,
          alternatives: allOptions.filter((option: string): boolean => option !== alternative),
        });
        if (this.currentResult) {
          this.callbacks.onChooseTranslation(this.currentResult.word, alternative);
        }
      });
      row.append(chip);
    }
    return row;
  }

  private createNote(text: string): HTMLParagraphElement {
    const note = document.createElement('p');
    note.className = 'taplex-muted';
    note.textContent = text;
    return note;
  }

  private createErrorRow(
    message: string,
    actionLabel: string,
    onAction: () => void,
  ): HTMLDivElement {
    const row = document.createElement('div');
    row.className = 'taplex-error';
    row.setAttribute('role', 'alert');

    const text = document.createElement('span');
    text.textContent = message;

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'taplex-retry-btn';
    button.textContent = actionLabel;
    button.addEventListener('click', onAction);

    row.append(text, button);
    return row;
  }

  /** Translates text into `container`, with its own loading, error and retry states. */
  private async translateInto(container: HTMLElement, text: string): Promise<void> {
    container.replaceChildren(this.createLoadingRow('Translating…'));
    this.reposition();

    const response = await this.callbacks.onTranslateText(text);
    if (!container.isConnected) {
      return;
    }

    if (response.code === 'context-invalidated') {
      this.showStaleNotice();
      return;
    }

    if (!response.ok) {
      container.replaceChildren(
        this.createErrorRow(
          describeError(response.code, 'translation service'),
          'Retry',
          (): void => void this.translateInto(container, text),
        ),
      );
    } else if (response.data) {
      const translated = document.createElement('p');
      translated.className = 'taplex-inline-translation';
      translated.lang = response.data.targetLanguage;
      translated.textContent = response.data.text;
      container.replaceChildren(translated);
    } else {
      container.replaceChildren(this.createNote('No translation found.'));
    }
    this.reposition();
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
      styleEl.textContent = `${tokenStyles}\n${tooltipStyles}`;
      this.shadowRoot.append(styleEl);

      document.documentElement.append(this.host);
      this.applyTheme();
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

    const phoneticEl = document.createElement('div');
    phoneticEl.className = 'taplex-phonetic taplex-hidden';
    this.phoneticEl = phoneticEl;

    wordGroup.append(wordEl, phoneticEl);

    const actions = document.createElement('div');
    actions.className = 'taplex-actions';

    actions.append(
      this.createAudioButton(),
      this.createSaveButton(header, initiallySaved),
      this.createCloseButton(),
    );
    header.append(wordGroup, actions);
    this.attachDragHandle(header);
    return header;
  }

  private buildPhraseHeader(initiallySaved: boolean): HTMLDivElement {
    const header = document.createElement('div');
    header.className = 'taplex-header';

    const title = document.createElement('h3');
    title.className = 'taplex-word';
    title.textContent = 'Phrase';

    const actions = document.createElement('div');
    actions.className = 'taplex-actions';

    const copyBtn = this.createCopyButton();
    this.copyBtn = copyBtn;

    actions.append(
      this.createAudioButton(),
      copyBtn,
      this.createSaveButton(header, initiallySaved),
      this.createCloseButton(),
    );
    header.append(title, actions);
    this.attachDragHandle(header);
    return header;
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

  private createSaveButton(header: HTMLElement, initiallySaved: boolean): HTMLButtonElement {
    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'taplex-icon-btn';
    saveBtn.append(this.createSvgIcon('star'));

    const showSaved = (saved: boolean): void => {
      header.classList.toggle('saved', saved);
      saveBtn.classList.toggle('saved', saved);
      saveBtn.title = saved ? 'Remove from saved words' : 'Save';
      saveBtn.setAttribute('aria-label', saveBtn.title);
    };
    showSaved(initiallySaved);

    saveBtn.addEventListener('click', (): void => {
      if (this.currentResult) {
        void this.callbacks.onToggleSave(this.currentResult).then(showSaved);
      }
    });
    return saveBtn;
  }

  private buildContextSection(word: string, contextSentence: string): HTMLDivElement {
    const section = document.createElement('div');

    const triggerBtn = document.createElement('button');
    triggerBtn.type = 'button';
    triggerBtn.className = 'taplex-text-btn';
    const btnText = document.createElement('span');
    btnText.textContent = 'Translate the whole sentence';
    triggerBtn.append(this.createSvgIcon('translate'), btnText);

    triggerBtn.addEventListener('click', (): void => {
      const box = document.createElement('div');
      box.className = 'taplex-context-box';
      const output = document.createElement('div');
      box.append(this.buildHighlightedSentence(contextSentence, word), output);
      section.replaceChildren(box);
      void this.translateInto(output, contextSentence);
    });

    section.append(triggerBtn);
    return section;
  }

  private buildHighlightedSentence(sentence: string, word: string): HTMLParagraphElement {
    const p = document.createElement('p');
    p.className = 'taplex-context-sentence';

    // Whole words only, so "art" isn't highlighted inside "party". `word` is letters, ' and -.
    const pattern = new RegExp(`(?<!\\p{L})${word}(?!\\p{L})`, 'iu');
    const start = straightenApostrophes(sentence).search(pattern);
    if (start === -1) {
      p.textContent = sentence;
      return p;
    }

    const mark = document.createElement('mark');
    mark.textContent = sentence.slice(start, start + word.length);
    p.append(sentence.slice(0, start), mark, sentence.slice(start + word.length));
    return p;
  }

  private buildMeaningsSection(meanings: WordMeaning[]): HTMLDivElement {
    const wrapper = document.createElement('div');
    const tabsRow = document.createElement('div');
    tabsRow.className = 'taplex-pos-tabs';

    const listEl = document.createElement('ol');

    const renderDefinitions = (meaning: WordMeaning): void => {
      listEl.className =
        meaning.definitions.length > 1 ? 'taplex-definitions numbered' : 'taplex-definitions';
      listEl.replaceChildren(
        ...meaning.definitions.map(
          (item: WordDefinition): HTMLLIElement => this.buildDefinition(item),
        ),
      );
      this.reposition();
    };

    if (meanings.length === 1) {
      const label = document.createElement('span');
      label.className = 'taplex-pos-tab';
      label.textContent = meanings[0].partOfSpeech;
      tabsRow.append(label);
    } else {
      const tabButtons = meanings.map((meaning: WordMeaning, index: number): HTMLButtonElement => {
        const tabBtn = document.createElement('button');
        tabBtn.type = 'button';
        tabBtn.className = 'taplex-pos-tab';
        tabBtn.textContent = meaning.partOfSpeech;
        tabBtn.addEventListener('click', (): void => {
          selectTab(index);
          renderDefinitions(meaning);
        });
        return tabBtn;
      });
      const selectTab = (selected: number): void => {
        tabButtons.forEach((btn: HTMLButtonElement, index: number): void => {
          btn.classList.toggle('active', index === selected);
          btn.setAttribute('aria-pressed', String(index === selected));
        });
      };
      selectTab(0);
      tabsRow.append(...tabButtons);
    }

    renderDefinitions(meanings[0]);
    wrapper.append(tabsRow, listEl);
    return wrapper;
  }

  private buildDefinition(item: WordDefinition): HTMLLIElement {
    const li = document.createElement('li');
    li.className = 'taplex-def-item';

    const definition = document.createElement('p');
    definition.textContent = item.definition;
    li.append(definition);

    if (item.example) {
      const example = document.createElement('p');
      example.className = 'taplex-example';
      example.textContent = `“${item.example}”`;
      li.append(example);
    }

    if (this.currentTargetLanguage !== 'none') {
      const output = document.createElement('div');
      output.className = 'taplex-def-translation';

      const translateBtn = document.createElement('button');
      translateBtn.type = 'button';
      translateBtn.className = 'taplex-text-btn';
      translateBtn.textContent = 'Translate meaning';
      translateBtn.addEventListener('click', (): void => {
        void this.translateInto(output, item.definition);
      });

      output.append(translateBtn);
      li.append(output);
    }

    return li;
  }

  private createCloseButton(): HTMLButtonElement {
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'taplex-icon-btn';
    closeBtn.title = 'Close (Esc)';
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

    const addPath = (d: string): void => {
      const path = document.createElementNS(svgNS, 'path');
      path.setAttribute('d', d);
      svg.append(path);
    };

    if (kind === 'audio') {
      addPath('M9.5 5.2L5.8 8.2H3.5v3.6h2.3l3.7 3V5.2z');
      addPath('M12.8 7.5a3.5 3.5 0 0 1 0 5');
      addPath('M15 5.5a6.2 6.2 0 0 1 0 9');
    } else if (kind === 'star') {
      addPath('M10 3.2l2.1 4.3 4.7.7-3.4 3.3.8 4.7L10 13.9l-4.2 2.3.8-4.7-3.4-3.3 4.7-.7L10 3.2z');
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
