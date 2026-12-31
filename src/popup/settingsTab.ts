import { getRequiredElement } from '@/popup/dom';
import { clearNotice, showNotice } from '@/popup/notice';
import { sendRuntimeMessage } from '@/services/messaging';
import {
  DEFAULT_SETTINGS,
  SUPPORTED_LANGUAGES,
  getLanguageLabel,
  type ExtensionSettings,
  type LanguageOption,
  type LanguageSetting,
  type ThemePreference,
} from '@/types';

export class SettingsTab {
  private readonly enabledToggle = getRequiredElement<HTMLInputElement>('enabled-toggle');
  private readonly languageSelect = getRequiredElement<HTMLSelectElement>('language-select');
  private readonly themeInputs = Array.from(
    document.querySelectorAll<HTMLInputElement>('input[name="theme"]'),
  );
  private settings: ExtensionSettings = { ...DEFAULT_SETTINGS };

  public async initialize(): Promise<void> {
    this.languageSelect.replaceChildren(
      ...SUPPORTED_LANGUAGES.map(
        (lang: LanguageOption): HTMLOptionElement =>
          new Option(getLanguageLabel(lang.code), lang.code),
      ),
    );

    const response = await sendRuntimeMessage({ type: 'GET_SETTINGS' });
    if (response.ok) {
      this.settings = response.data;
    } else {
      showNotice("Couldn't load your settings. Close and reopen TapLex.");
      this.disableControls();
    }
    this.render();
    this.listen();
  }

  private listen(): void {
    this.enabledToggle.addEventListener('change', (): void => {
      void this.save({ enabled: this.enabledToggle.checked });
    });
    this.languageSelect.addEventListener('change', (): void => {
      void this.save({ targetLanguage: this.languageSelect.value as LanguageSetting });
    });
    for (const input of this.themeInputs) {
      input.addEventListener('change', (): void => {
        const theme = input.value as ThemePreference;
        this.applyTheme(theme);
        void this.save({ theme });
      });
    }
  }

  private async save(patch: Partial<ExtensionSettings>): Promise<void> {
    const response = await sendRuntimeMessage({ type: 'UPDATE_SETTINGS', payload: patch });
    if (response.ok) {
      this.settings = response.data;
      clearNotice();
      return;
    }
    // Put the control back, so it doesn't show a choice that wasn't saved.
    this.render();
    showNotice("Couldn't save that setting. Try again.");
  }

  private render(): void {
    this.enabledToggle.checked = this.settings.enabled;
    this.languageSelect.value = this.settings.targetLanguage;
    for (const input of this.themeInputs) {
      input.checked = input.value === this.settings.theme;
    }
    this.applyTheme(this.settings.theme);
  }

  private applyTheme(theme: ThemePreference): void {
    document.documentElement.style.colorScheme = theme === 'system' ? 'light dark' : theme;
  }

  private disableControls(): void {
    const controls = [
      this.enabledToggle,
      this.languageSelect,
      ...this.themeInputs,
    ];
    for (const control of controls) {
      control.disabled = true;
    }
  }
}
