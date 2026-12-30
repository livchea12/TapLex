import {
  DEFAULT_SETTINGS,
  SUPPORTED_LANGUAGES,
  getLanguageLabel,
  normalizePhrase,
  normalizeWord,
  type DictionaryData,
  type ExtensionSettings,
  type LanguageOption,
  type RuntimeMessage,
  type RuntimeResponse,
  type SavedWord,
  type TargetLanguageCode,
  type TranslationData,
  type TriggerMode,
} from '@/types';

function sendMessage<T>(message: RuntimeMessage): Promise<RuntimeResponse<T>> {
  return new Promise<RuntimeResponse<T>>((resolve): void => {
    chrome.runtime.sendMessage(message, (response: RuntimeResponse<T> | undefined): void => {
      if (chrome.runtime.lastError || !response) {
        resolve({
          ok: false,
          error: chrome.runtime.lastError?.message ?? 'Background service worker unavailable.',
        });
        return;
      }
      resolve(response);
    });
  });
}

function getRequiredElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`Missing required popup element: #${id}`);
  }
  return element as T;
}

const enabledToggle = getRequiredElement<HTMLInputElement>('enabled-toggle');
const triggerSelect = getRequiredElement<HTMLSelectElement>('trigger-select');
const languageSelect = getRequiredElement<HTMLSelectElement>('language-select');
const tabLookup = getRequiredElement<HTMLButtonElement>('tab-lookup');
const tabSaved = getRequiredElement<HTMLButtonElement>('tab-saved');
const savedCountEl = getRequiredElement<HTMLSpanElement>('saved-count');
const panelLookup = getRequiredElement<HTMLElement>('panel-lookup');
const panelSaved = getRequiredElement<HTMLElement>('panel-saved');
const searchForm = getRequiredElement<HTMLFormElement>('search-form');
const searchInput = getRequiredElement<HTMLInputElement>('search-input');
const searchResult = getRequiredElement<HTMLElement>('search-result');
const savedListEl = getRequiredElement<HTMLDivElement>('saved-list');

let currentSettings: ExtensionSettings = { ...DEFAULT_SETTINGS };
let activeSearchId = 0;

interface PopupSearchState {
  text: string;
  isPhrase: boolean;
  dictionary: DictionaryData | null;
  translation: TranslationData | null;
  dictionaryDone: boolean;
  translationDone: boolean;
}

function populateLanguageOptions(): void {
  languageSelect.replaceChildren();
  SUPPORTED_LANGUAGES.forEach((lang: LanguageOption): void => {
    const option = document.createElement('option');
    option.value = lang.code;
    option.textContent = getLanguageLabel(lang.code);
    languageSelect.append(option);
  });
}

function setActiveTab(tab: 'lookup' | 'saved'): void {
  const isLookup = tab === 'lookup';
  tabLookup.classList.toggle('active', isLookup);
  tabSaved.classList.toggle('active', !isLookup);
  tabLookup.setAttribute('aria-selected', String(isLookup));
  tabSaved.setAttribute('aria-selected', String(!isLookup));
  panelLookup.classList.toggle('hidden', !isLookup);
  panelSaved.classList.toggle('hidden', isLookup);
}

function renderProgressiveResult(state: PopupSearchState): void {
  searchResult.replaceChildren();
  searchResult.classList.remove('hidden');

  const head = document.createElement('div');
  head.className = 'result-head';

  const wordEl = document.createElement('h2');
  wordEl.className = 'result-word';
  wordEl.textContent = state.isPhrase ? 'Phrase Translation' : (state.dictionary?.word ?? state.text);
  head.append(wordEl);

  if (!state.isPhrase && state.dictionary?.phonetic) {
    const phoneticEl = document.createElement('span');
    phoneticEl.className = 'result-phonetic';
    phoneticEl.textContent = state.dictionary.phonetic;
    head.append(phoneticEl);
  }
  searchResult.append(head);

  if (state.isPhrase) {
    const sourceEl = document.createElement('p');
    sourceEl.className = 'result-def';
    sourceEl.textContent = state.text;
    searchResult.append(sourceEl);
  }

  if (state.translation) {
    const transEl = document.createElement('div');
    transEl.className = 'result-translation';
    transEl.textContent = state.translation.text;
    searchResult.append(transEl);

    if (state.translation.alternatives && state.translation.alternatives.length > 0) {
      const altEl = document.createElement('p');
      altEl.className = 'result-phonetic';
      altEl.textContent = `Also: ${state.translation.alternatives.join(' · ')}`;
      searchResult.append(altEl);
    }
  } else if (!state.translationDone) {
    const loadingTrans = document.createElement('p');
    loadingTrans.className = 'result-phonetic';
    loadingTrans.textContent = 'Translating…';
    searchResult.append(loadingTrans);
  } else if (state.isPhrase) {
    const errEl = document.createElement('div');
    errEl.className = 'result-error';
    errEl.textContent = 'Could not translate this phrase right now.';
    searchResult.append(errEl);
    return;
  }

  if (state.isPhrase) {
    return;
  }

  const firstMeaning = state.dictionary?.meanings[0];
  if (firstMeaning) {
    const posBadge = document.createElement('span');
    posBadge.className = 'result-pos';
    posBadge.textContent = firstMeaning.partOfSpeech;
    searchResult.append(posBadge);

    const firstDef = firstMeaning.definitions[0];
    if (firstDef) {
      const defEl = document.createElement('p');
      defEl.className = 'result-def';
      defEl.textContent = firstDef.definition;
      searchResult.append(defEl);

      if (firstDef.example) {
        const exEl = document.createElement('p');
        exEl.className = 'result-example';
        exEl.textContent = `“${firstDef.example}”`;
        searchResult.append(exEl);
      }
    }
  } else if (!state.dictionaryDone) {
    const loadingDef = document.createElement('p');
    loadingDef.className = 'result-phonetic';
    loadingDef.textContent = 'Loading definition…';
    searchResult.append(loadingDef);
  } else if (state.translationDone && !state.translation) {
    const errEl = document.createElement('div');
    errEl.className = 'result-error';
    errEl.textContent = `No definition or translation found for "${state.text}".`;
    searchResult.append(errEl);
  }
}

function renderLookupError(message: string): void {
  searchResult.replaceChildren();
  searchResult.classList.remove('hidden');
  const errEl = document.createElement('div');
  errEl.className = 'result-error';
  errEl.textContent = message;
  searchResult.append(errEl);
}

function renderSavedWords(words: SavedWord[]): void {
  savedCountEl.textContent = String(words.length);
  savedListEl.replaceChildren();

  if (words.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent =
      'No saved words yet. Click the ★ button on any word popup while reading to save it here.';
    savedListEl.append(empty);
    return;
  }

  for (const item of words) {
    const card = document.createElement('article');
    card.className = 'saved-item';

    const head = document.createElement('div');
    head.className = 'saved-item-head';

    const wordEl = document.createElement('span');
    wordEl.className = 'saved-word';
    wordEl.textContent = item.partOfSpeech ? `${item.word} (${item.partOfSpeech})` : item.word;

    const actions = document.createElement('div');
    actions.className = 'saved-actions';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'edit-btn';
    editBtn.textContent = 'Edit';

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'remove-btn';
    removeBtn.textContent = 'Remove';
    removeBtn.addEventListener('click', (): void => {
      void sendMessage<SavedWord[]>({
        type: 'REMOVE_SAVED_WORD',
        payload: { word: item.word },
      }).then((res: RuntimeResponse<SavedWord[]>): void => {
        if (res.ok && Array.isArray(res.data)) {
          renderSavedWords(res.data);
        }
      });
    });

    actions.append(editBtn, removeBtn);
    head.append(wordEl, actions);
    card.append(head);

    const translationRow = document.createElement('div');
    if (item.translation) {
      const transEl = document.createElement('div');
      transEl.className = 'saved-translation';
      transEl.textContent = item.translation;
      translationRow.append(transEl);
    }
    card.append(translationRow);

    editBtn.addEventListener('click', (): void => {
      const form = document.createElement('form');
      form.className = 'edit-form';

      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'edit-input';
      input.value = item.translation ?? '';
      input.placeholder = 'Enter preferred translation…';

      const saveEditBtn = document.createElement('button');
      saveEditBtn.type = 'submit';
      saveEditBtn.className = 'save-edit-btn';
      saveEditBtn.textContent = 'Save';

      const cancelEditBtn = document.createElement('button');
      cancelEditBtn.type = 'button';
      cancelEditBtn.className = 'remove-btn';
      cancelEditBtn.textContent = 'Cancel';
      cancelEditBtn.addEventListener('click', (): void => {
        renderSavedWords(words);
      });

      form.addEventListener('submit', (event: SubmitEvent): void => {
        event.preventDefault();
        void sendMessage<SavedWord[]>({
          type: 'UPDATE_SAVED_WORD_TRANSLATION',
          payload: {
            word: item.word,
            translation: input.value,
          },
        }).then((res: RuntimeResponse<SavedWord[]>): void => {
          if (res.ok && Array.isArray(res.data)) {
            renderSavedWords(res.data);
          }
        });
      });

      form.append(input, saveEditBtn, cancelEditBtn);
      translationRow.replaceChildren(form);
      input.focus();
    });

    if (item.definition) {
      const defEl = document.createElement('p');
      defEl.className = 'saved-meta';
      defEl.textContent = item.definition;
      card.append(defEl);
    }

    savedListEl.append(card);
  }
}

async function persistSettings(patch: Partial<ExtensionSettings>): Promise<void> {
  const response = await sendMessage<ExtensionSettings>({
    type: 'UPDATE_SETTINGS',
    payload: patch,
  });
  if (response.ok && response.data) {
    currentSettings = response.data;
  }
}

function handleSearchSubmit(event: SubmitEvent): void {
  event.preventDefault();
  const raw = searchInput.value;
  const singleWord = !/\s/.test(raw.trim()) ? normalizeWord(raw) : null;
  const phrase = singleWord ? null : normalizePhrase(raw);

  if (!singleWord && !phrase) {
    renderLookupError('Please enter a valid English word or phrase.');
    return;
  }

  const targetLanguage = currentSettings.targetLanguage;
  if (phrase && targetLanguage === 'none') {
    renderLookupError('Pick a translation language below to translate phrases.');
    return;
  }

  const searchId = ++activeSearchId;
  const queryText = singleWord ?? phrase ?? '';
  const isPhrase = phrase !== null;

  const state: PopupSearchState = {
    text: queryText,
    isPhrase,
    dictionary: null,
    translation: null,
    dictionaryDone: isPhrase,
    translationDone: targetLanguage === 'none',
  };

  renderProgressiveResult(state);

  if (!isPhrase) {
    void sendMessage<DictionaryData | null>({
      type: 'LOOKUP_DICTIONARY',
      payload: { word: queryText },
    }).then((response: RuntimeResponse<DictionaryData | null>): void => {
      if (searchId !== activeSearchId) {
        return;
      }
      state.dictionaryDone = true;
      state.dictionary = response.ok ? (response.data ?? null) : null;
      renderProgressiveResult(state);
    });
  }

  if (targetLanguage !== 'none') {
    void sendMessage<TranslationData | null>({
      type: 'LOOKUP_TRANSLATION',
      payload: {
        text: queryText,
        targetLanguage,
      },
    }).then((response: RuntimeResponse<TranslationData | null>): void => {
      if (searchId !== activeSearchId) {
        return;
      }
      state.translationDone = true;
      state.translation = response.ok ? (response.data ?? null) : null;
      renderProgressiveResult(state);
    });
  }
}

async function initialize(): Promise<void> {
  populateLanguageOptions();

  const [settingsRes, savedRes] = await Promise.all([
    sendMessage<ExtensionSettings>({ type: 'GET_SETTINGS' }),
    sendMessage<SavedWord[]>({ type: 'GET_SAVED_WORDS' }),
  ]);

  if (settingsRes.ok && settingsRes.data) {
    currentSettings = settingsRes.data;
  }

  enabledToggle.checked = currentSettings.enabled;
  triggerSelect.value = currentSettings.triggerMode;
  languageSelect.value = currentSettings.targetLanguage;

  if (savedRes.ok && Array.isArray(savedRes.data)) {
    renderSavedWords(savedRes.data);
  } else {
    renderSavedWords([]);
  }

  enabledToggle.addEventListener('change', (): void => {
    void persistSettings({ enabled: enabledToggle.checked });
  });

  triggerSelect.addEventListener('change', (): void => {
    void persistSettings({ triggerMode: triggerSelect.value as TriggerMode });
  });

  languageSelect.addEventListener('change', (): void => {
    void persistSettings({ targetLanguage: languageSelect.value as TargetLanguageCode });
  });

  tabLookup.addEventListener('click', (): void => setActiveTab('lookup'));
  tabSaved.addEventListener('click', (): void => setActiveTab('saved'));
  searchForm.addEventListener('submit', (event: SubmitEvent): void => {
    handleSearchSubmit(event);
  });
}

void initialize();
