import { getActiveSite, requestSiteAccess, type ActiveSite } from '@/popup/activeSite';
import { createLoadError, getRequiredElement } from '@/popup/dom';
import { clearNotice, showNotice } from '@/popup/notice';
import { sendRuntimeMessage } from '@/services/messaging';
import { createButton, createElement } from '@/ui/dom';

export class SitesTab {
  private readonly bannerEl = getRequiredElement('site-banner');
  private readonly countEl = getRequiredElement('sites-count');
  private readonly listEl = getRequiredElement('sites-list');
  private activeSite: ActiveSite | null = null;
  private domains: string[] = [];
  private isConfirming = false;

  public async initialize(): Promise<void> {
    this.activeSite = await getActiveSite();
    await this.load();
  }

  private async load(): Promise<void> {
    const response = await sendRuntimeMessage({ type: 'GET_ALLOWED_SITES' });
    if (response.ok) {
      this.show(response.data);
      return;
    }
    this.countEl.textContent = '?';
    this.bannerEl.classList.add('hidden');
    this.listEl.replaceChildren(
      createLoadError("Couldn't load your allowed sites.", (): void => void this.load()),
    );
  }

  private show(domains: string[]): void {
    this.domains = domains;
    this.isConfirming = false;
    this.renderBanner();
    this.renderList();
  }

  private setConfirming(isConfirming: boolean): void {
    this.isConfirming = isConfirming;
    this.renderBanner();
  }

  private async allow(site: ActiveSite): Promise<void> {
    clearNotice();
    try {
      if (!(await requestSiteAccess(site.domain))) {
        this.setConfirming(false);
        showNotice(`TapLex wasn't given permission to run on ${site.domain}.`);
        return;
      }
    } catch {
      this.setConfirming(false);
      showNotice(`Couldn't ask for permission to run on ${site.domain}.`);
      return;
    }

    const response = await sendRuntimeMessage({ type: 'ADD_ALLOWED_SITE', payload: site });
    if (response.ok) {
      this.show(response.data);
    } else {
      this.setConfirming(false);
      showNotice(`Couldn't add ${site.domain}. Try again.`);
    }
  }

  private async remove(domain: string): Promise<void> {
    clearNotice();
    const response = await sendRuntimeMessage({ type: 'REMOVE_ALLOWED_SITE', payload: { domain } });
    if (response.ok) {
      this.show(response.data);
    } else {
      showNotice(`Couldn't remove ${domain}. Try again.`);
    }
  }

  private renderBanner(): void {
    const site = this.activeSite;
    this.bannerEl.classList.toggle('hidden', site === null);
    this.bannerEl.replaceChildren();
    if (!site) {
      return;
    }

    const isAllowed = this.domains.includes(site.domain);
    const info = createElement('div', 'site-info');
    info.append(
      createElement('span', 'site-domain', site.domain),
      createElement(
        'span',
        isAllowed ? 'site-status allowed' : 'site-status',
        isAllowed ? 'Allowed on this site' : 'Not on allowlist',
      ),
    );

    const row = createElement('div', 'site-banner-row');
    row.append(info);
    this.bannerEl.append(row);

    if (isAllowed) {
      row.append(
        createButton('remove-btn', 'Remove', (): void => void this.remove(site.domain)),
      );
    } else if (this.isConfirming) {
      this.bannerEl.append(this.buildConfirmation(site));
    } else {
      row.append(createButton('primary-btn', 'Allow site', (): void => this.setConfirming(true)));
    }
  }

  private buildConfirmation(site: ActiveSite): HTMLDivElement {
    const actions = createElement('div', 'site-confirm-actions');
    actions.append(
      createButton('primary-btn', 'Confirm', (): void => void this.allow(site)),
      createButton('edit-btn', 'Cancel', (): void => this.setConfirming(false)),
    );

    const row = createElement('div', 'site-confirm');
    row.append(createElement('span', '', `Enable TapLex on ${site.domain}?`), actions);
    return row;
  }

  private renderList(): void {
    this.countEl.textContent = String(this.domains.length);

    if (this.domains.length === 0) {
      this.listEl.replaceChildren(
        createElement(
          'div',
          'empty-state',
          'No allowed sites yet. Open a news website and click “Allow site” above to enable TapLex there.',
        ),
      );
      return;
    }

    this.listEl.replaceChildren(
      ...this.domains.map((domain: string): HTMLDivElement => {
        const item = createElement('div', 'site-item');
        item.append(
          createElement('span', 'site-item-domain', domain),
          createButton('remove-btn', 'Remove', (): void => void this.remove(domain)),
        );
        return item;
      }),
    );
  }
}
