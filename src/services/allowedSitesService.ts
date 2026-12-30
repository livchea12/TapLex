export const ALLOWED_SITES_STORAGE_KEY = 'taplex_allowed_sites_v1';
export const DYNAMIC_SCRIPT_ID = 'taplex-allowed-sites';

export function normalizeSiteHost(rawUrlOrHost: string): string | null {
  const trimmed = rawUrlOrHost.trim();
  if (!trimmed) {
    return null;
  }

  let hostname: string;
  try {
    const parsed = trimmed.includes('://') ? new URL(trimmed) : new URL(`https://${trimmed}`);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    hostname = parsed.hostname;
  } catch {
    return null;
  }

  const normalized = hostname.toLowerCase().replace(/\.$/, '').replace(/^www\./, '');
  if (!normalized || !/^[a-z0-9.-]+$/.test(normalized)) {
    return null;
  }

  return normalized;
}

export function domainToMatchPatterns(domain: string): string[] {
  const normalized = normalizeSiteHost(domain);
  if (!normalized) {
    return [];
  }
  return [
    `https://${normalized}/*`,
    `https://www.${normalized}/*`,
    `http://${normalized}/*`,
    `http://www.${normalized}/*`,
  ];
}

export function extractDomainsFromOrigins(origins: readonly string[]): string[] {
  const unique = new Set<string>();
  for (const origin of origins) {
    const cleaned = origin.replace(/\/\*$/, '');
    const normalized = normalizeSiteHost(cleaned);
    if (normalized) {
      unique.add(normalized);
    }
  }
  return Array.from(unique).sort((a: string, b: string): number => a.localeCompare(b));
}

export class AllowedSitesService {
  private pendingWrite: Promise<unknown> = Promise.resolve();

  public async listDomains(): Promise<string[]> {
    const stored = await chrome.storage.local.get(ALLOWED_SITES_STORAGE_KEY);
    const raw = stored[ALLOWED_SITES_STORAGE_KEY];
    if (!Array.isArray(raw)) {
      return [];
    }

    const unique = new Set<string>();
    for (const item of raw) {
      if (typeof item !== 'string') {
        continue;
      }
      const normalized = normalizeSiteHost(item);
      if (normalized) {
        unique.add(normalized);
      }
    }

    return Array.from(unique).sort((a: string, b: string): number => a.localeCompare(b));
  }

  public addDomain(rawDomain: string): Promise<string[]> {
    const normalized = normalizeSiteHost(rawDomain);
    if (!normalized) {
      throw new Error('Invalid website domain.');
    }

    return this.update((domains: string[]): string[] => {
      if (domains.includes(normalized)) {
        return domains;
      }
      return [...domains, normalized].sort((a: string, b: string): number => a.localeCompare(b));
    });
  }

  public removeDomain(rawDomain: string): Promise<string[]> {
    const normalized = normalizeSiteHost(rawDomain);
    if (!normalized) {
      return this.listDomains();
    }

    return this.update((domains: string[]): string[] =>
      domains.filter((item: string): boolean => item !== normalized),
    );
  }

  public async isAllowed(rawUrlOrHost: string): Promise<boolean> {
    const normalized = normalizeSiteHost(rawUrlOrHost);
    if (!normalized) {
      return false;
    }
    const domains = await this.listDomains();
    return domains.includes(normalized);
  }

  public async syncRegisteredScripts(providedDomains?: string[]): Promise<void> {
    const domains = providedDomains ?? (await this.listDomains());
    const existing = await chrome.scripting.getRegisteredContentScripts({
      ids: [DYNAMIC_SCRIPT_ID],
    });
    const isRegistered = existing.length > 0;

    if (domains.length === 0) {
      if (isRegistered) {
        await chrome.scripting.unregisterContentScripts({ ids: [DYNAMIC_SCRIPT_ID] });
      }
      return;
    }

    const matches = domains.flatMap(domainToMatchPatterns);
    const definition: chrome.scripting.RegisteredContentScript = {
      id: DYNAMIC_SCRIPT_ID,
      matches,
      js: ['content.js'],
      runAt: 'document_idle',
      persistAcrossSessions: true,
    };

    if (isRegistered) {
      await chrome.scripting.updateContentScripts([definition]);
    } else {
      await chrome.scripting.registerContentScripts([definition]);
    }
  }

  public async pruneRevokedPermissions(): Promise<string[]> {
    const domains = await this.listDomains();
    const stillGranted: string[] = [];

    for (const domain of domains) {
      const patterns = domainToMatchPatterns(domain);
      const granted = await chrome.permissions.contains({ origins: patterns });
      if (granted) {
        stillGranted.push(domain);
      }
    }

    if (stillGranted.length !== domains.length) {
      await this.update((): string[] => stillGranted);
      await this.syncRegisteredScripts(stillGranted);
    }

    return stillGranted;
  }

  private update(change: (domains: string[]) => string[]): Promise<string[]> {
    const run = async (): Promise<string[]> => {
      const next = change(await this.listDomains());
      await chrome.storage.local.set({ [ALLOWED_SITES_STORAGE_KEY]: next });
      return next;
    };
    const result = this.pendingWrite.then(run, run);
    this.pendingWrite = result;
    return result;
  }
}
