import { domainToMatchPatterns, normalizeSiteHost } from '@/services/allowedSitesService';
import { sendRuntimeMessage } from '@/services/messaging';
import {
  DEFAULT_SETTINGS,
  SUPPORTED_LANGUAGES,
  getLanguageLabel,
  type ExtensionSettings,
  type LanguageOption,
  type RuntimeResponse,
  type SavedWord,
  type TargetLanguageCode,
  type ThemePreference,
  type TriggerMode,
} from '@/types';

function getRequiredElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`Missing required popup element: #${id}`);
  }
  return element as T;
}

const enabledToggle = getRequiredElement<HTMLInputElement>('enabled-toggle');
const siteBannerEl = getRequiredElement<HTMLElement>('site-banner');
const triggerSelect = getRequiredElement<HTMLSelectElement>('trigger-select');
const languageSelect = getRequiredElement<HTMLSelectElement>('language-select');
const themeInputs = Array.from(
  document.querySelectorAll<HTMLInputElement>('input[name="theme"]'),
);
const tabSettings = getRequiredElement<HTMLButtonElement>('tab-settings');
const tabSites = getRequiredElement<HTMLButtonElement>('tab-sites');
const tabSaved = getRequiredElement<HTMLButtonElement>('tab-saved');
const sitesCountEl = getRequiredElement<HTMLSpanElement>('sites-count');
const savedCountEl = getRequiredElement<HTMLSpanElement>('saved-count');
const panelSettings = getRequiredElement<HTMLElement>('panel-settings');
const panelSites = getRequiredElement<HTMLElement>('panel-sites');
const panelSaved = getRequiredElement<HTMLElement>('panel-saved');
const sitesListEl = getRequiredElement<HTMLDivElement>('sites-list');
const savedListEl = getRequiredElement<HTMLDivElement>('saved-list');

type PopupTab = 'settings' | 'sites' | 'saved';

let currentSettings: ExtensionSettings = { ...DEFAULT_SETTINGS };
let allowedDomains: string[] = [];
let activeTabDomain: string | null = null;
let activeTabId: number | undefined;
let confirmingCurrentSite = false;
let siteBannerError: string | null = null;

function populateLanguageOptions(): void {
  languageSelect.replaceChildren();
  SUPPORTED_LANGUAGES.forEach((lang: LanguageOption): void => {
    const option = document.createElement('option');
    option.value = lang.code;
    option.textContent = getLanguageLabel(lang.code);
    languageSelect.append(option);
  });
}

function applyTheme(theme: ThemePreference): void {
  document.documentElement.style.colorScheme = theme === 'system' ? 'light dark' : theme;
}

function setActiveTab(tab: PopupTab): void {
  const tabs: Array<[PopupTab, HTMLButtonElement, HTMLElement]> = [
    ['settings', tabSettings, panelSettings],
    ['sites', tabSites, panelSites],
    ['saved', tabSaved, panelSaved],
  ];

  for (const [key, button, panel] of tabs) {
    const isActive = key === tab;
    button.classList.toggle('active', isActive);
    button.setAttribute('aria-selected', String(isActive));
    panel.classList.toggle('hidden', !isActive);
  }
}

async function detectActiveTab(): Promise<void> {
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const activeTab = tabs[0];
    activeTabId = activeTab?.id;
    activeTabDomain = activeTab?.url ? normalizeSiteHost(activeTab.url) : null;
  } catch {
    activeTabId = undefined;
    activeTabDomain = null;
  }
}

async function handleConfirmAllowSite(domain: string): Promise<void> {
  siteBannerError = null;
  const origins = domainToMatchPatterns(domain);

  let granted = false;
  let requestError: string | null = null;
  try {
    granted = await chrome.permissions.request({ origins });
  } catch (error: unknown) {
    granted = false;
    requestError = error instanceof Error ? error.message : 'Could not request site permission.';
  }

  if (!granted) {
    confirmingCurrentSite = false;
    siteBannerError = requestError ?? 'Site permission was not granted.';
    renderSiteBanner();
    return;
  }

  const res = await sendRuntimeMessage<string[]>({
    type: 'ADD_ALLOWED_SITE',
    payload: { domain, tabId: activeTabId },
  });

  confirmingCurrentSite = false;
  if (res.ok && Array.isArray(res.data)) {
    allowedDomains = res.data;
    renderAllowedSites();
    renderSiteBanner();
  } else {
    siteBannerError = res.error ?? 'Could not add this site.';
    renderSiteBanner();
  }
}

async function handleRemoveSite(domain: string): Promise<void> {
  siteBannerError = null;
  const res = await sendRuntimeMessage<string[]>({
    type: 'REMOVE_ALLOWED_SITE',
    payload: { domain },
  });
  if (res.ok && Array.isArray(res.data)) {
    allowedDomains = res.data;
    confirmingCurrentSite = false;
    renderAllowedSites();
    renderSiteBanner();
  }
}

function renderSiteBanner(): void {
  siteBannerEl.replaceChildren();

  if (!activeTabDomain) {
    siteBannerEl.classList.add('hidden');
    return;
  }

  const domain = activeTabDomain;
  const isAllowed = allowedDomains.includes(domain);
  siteBannerEl.classList.remove('hidden');

  const row = document.createElement('div');
  row.className = 'site-banner-row';

  const info = document.createElement('div');
  info.className = 'site-info';

  const domainEl = document.createElement('span');
  domainEl.className = 'site-domain';
  domainEl.textContent = domain;

  const statusEl = document.createElement('span');
  statusEl.className = isAllowed ? 'site-status allowed' : 'site-status';
  statusEl.textContent = isAllowed ? 'Allowed on this site' : 'Not on allowlist';

  info.append(domainEl, statusEl);
  row.append(info);

  if (isAllowed) {
    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'remove-btn';
    removeBtn.textContent = 'Remove';
    removeBtn.addEventListener('click', (): void => {
      void handleRemoveSite(domain);
    });
    row.append(removeBtn);
  } else if (!confirmingCurrentSite) {
    const allowBtn = document.createElement('button');
    allowBtn.type = 'button';
    allowBtn.className = 'site-allow-btn';
    allowBtn.textContent = 'Allow site';
    allowBtn.addEventListener('click', (): void => {
      siteBannerError = null;
      confirmingCurrentSite = true;
      renderSiteBanner();
    });
    row.append(allowBtn);
  }

  siteBannerEl.append(row);

  if (!isAllowed && confirmingCurrentSite) {
    const confirmRow = document.createElement('div');
    confirmRow.className = 'site-confirm';

    const prompt = document.createElement('span');
    prompt.textContent = `Enable TapLex on ${domain}?`;

    const actions = document.createElement('div');
    actions.className = 'site-confirm-actions';

    const confirmBtn = document.createElement('button');
    confirmBtn.type = 'button';
    confirmBtn.className = 'site-allow-btn';
    confirmBtn.textContent = 'Confirm';
    confirmBtn.addEventListener('click', (): void => {
      void handleConfirmAllowSite(domain);
    });

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'edit-btn';
    cancelBtn.textContent = 'Cancel';
    cancelBtn.addEventListener('click', (): void => {
      confirmingCurrentSite = false;
      renderSiteBanner();
    });

    actions.append(confirmBtn, cancelBtn);
    confirmRow.append(prompt, actions);
    siteBannerEl.append(confirmRow);
  }

  if (siteBannerError) {
    const note = document.createElement('p');
    note.className = 'site-note';
    note.textContent = siteBannerError;
    siteBannerEl.append(note);
  }
}

function renderAllowedSites(): void {
  sitesCountEl.textContent = String(allowedDomains.length);
  sitesListEl.replaceChildren();

  if (allowedDomains.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent =
      'No allowed sites yet. Open a news website and click “Allow site” above to enable TapLex there.';
    sitesListEl.append(empty);
    return;
  }

  for (const domain of allowedDomains) {
    const item = document.createElement('div');
    item.className = 'site-item';

    const domainEl = document.createElement('span');
    domainEl.className = 'site-item-domain';
    domainEl.textContent = domain;

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'remove-btn';
    removeBtn.textContent = 'Remove';
    removeBtn.addEventListener('click', (): void => {
      void handleRemoveSite(domain);
    });

    item.append(domainEl, removeBtn);
    sitesListEl.append(item);
  }
}

function renderSavedWords(words: SavedWord[]): void {
  savedCountEl.textContent = String(words.length);
  savedListEl.replaceChildren();

  if (words.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent =
      'No saved words yet. Look up a word on any allowed site, then click the star to keep it here.';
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
    wordEl.textContent = item.word;
    if (item.partOfSpeech) {
      const posEl = document.createElement('span');
      posEl.className = 'saved-pos';
      posEl.textContent = item.partOfSpeech;
      wordEl.append(' ', posEl);
    }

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
      void sendRuntimeMessage<SavedWord[]>({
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
      transEl.lang = item.targetLanguage;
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
      cancelEditBtn.className = 'edit-btn';
      cancelEditBtn.textContent = 'Cancel';
      cancelEditBtn.addEventListener('click', (): void => {
        renderSavedWords(words);
      });

      form.addEventListener('submit', (event: SubmitEvent): void => {
        event.preventDefault();
        void sendRuntimeMessage<SavedWord[]>({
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
  const response = await sendRuntimeMessage<ExtensionSettings>({
    type: 'UPDATE_SETTINGS',
    payload: patch,
  });
  if (response.ok && response.data) {
    currentSettings = response.data;
  }
}

async function initialize(): Promise<void> {
  populateLanguageOptions();

  const [settingsRes, savedRes, sitesRes] = await Promise.all([
    sendRuntimeMessage<ExtensionSettings>({ type: 'GET_SETTINGS' }),
    sendRuntimeMessage<SavedWord[]>({ type: 'GET_SAVED_WORDS' }),
    sendRuntimeMessage<string[]>({ type: 'GET_ALLOWED_SITES' }),
    detectActiveTab(),
  ]);

  if (settingsRes.ok && settingsRes.data) {
    currentSettings = settingsRes.data;
  }

  enabledToggle.checked = currentSettings.enabled;
  triggerSelect.value = currentSettings.triggerMode;
  languageSelect.value = currentSettings.targetLanguage;
  applyTheme(currentSettings.theme);
  themeInputs.forEach((input: HTMLInputElement): void => {
    input.checked = input.value === currentSettings.theme;
  });

  allowedDomains = sitesRes.ok && Array.isArray(sitesRes.data) ? sitesRes.data : [];
  renderAllowedSites();
  renderSiteBanner();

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

  themeInputs.forEach((input: HTMLInputElement): void => {
    input.addEventListener('change', (): void => {
      const theme = input.value as ThemePreference;
      applyTheme(theme);
      void persistSettings({ theme });
    });
  });

  tabSettings.addEventListener('click', (): void => setActiveTab('settings'));
  tabSites.addEventListener('click', (): void => setActiveTab('sites'));
  tabSaved.addEventListener('click', (): void => setActiveTab('saved'));
}

void initialize();
