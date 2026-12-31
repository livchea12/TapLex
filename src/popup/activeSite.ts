import { domainToMatchPatterns, normalizeSiteHost } from '@/services/allowedSitesService';

export interface ActiveSite {
  domain: string;
  tabId: number | undefined;
}

export async function getActiveSite(): Promise<ActiveSite | null> {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const domain = tab?.url ? normalizeSiteHost(tab.url) : null;
    return domain ? { domain, tabId: tab.id } : null;
  } catch {
    return null;
  }
}

/** Opens the browser's permission prompt. Must be called from a click. */
export function requestSiteAccess(domain: string): Promise<boolean> {
  return chrome.permissions.request({ origins: domainToMatchPatterns(domain) });
}
