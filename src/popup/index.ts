import { getRequiredElement } from '@/popup/dom';
import { SavedWordsTab } from '@/popup/savedWordsTab';
import { SettingsTab } from '@/popup/settingsTab';
import { SitesTab } from '@/popup/sitesTab';

const TAB_NAMES = ['settings', 'sites', 'saved'] as const;
type TabName = (typeof TAB_NAMES)[number];

function selectTab(selected: TabName): void {
  for (const name of TAB_NAMES) {
    const isActive = name === selected;
    const button = getRequiredElement(`tab-${name}`);
    button.classList.toggle('active', isActive);
    button.setAttribute('aria-selected', String(isActive));
    getRequiredElement(`panel-${name}`).classList.toggle('hidden', !isActive);
  }
}

for (const name of TAB_NAMES) {
  getRequiredElement(`tab-${name}`).addEventListener('click', (): void => selectTab(name));
}

void new SettingsTab().initialize();
void new SitesTab().initialize();
void new SavedWordsTab().initialize();
