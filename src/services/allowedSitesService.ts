import { SerialQueue } from '@/services/serialQueue';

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

/** Turns URLs, match patterns or stored values into a sorted list of valid site names. */
export function toUniqueDomains(values: readonly unknown[]): string[] {
  const unique = new Set<string>();
  for (const value of values) {
    const domain = typeof value === 'string' ? normalizeSiteHost(value) : null;
    if (domain) {
      unique.add(domain);
    }
  }
  return Array.from(unique).sort((a: string, b: string): number => a.localeCompare(b));
}

export class AllowedSitesService {
  private readonly writes = new SerialQueue();
  private readonly syncs = new SerialQueue();

  public async listDomains(): Promise<string[]> {
    const stored = await chrome.storage.local.get(ALLOWED_SITES_STORAGE_KEY);
    const raw: unknown = stored[ALLOWED_SITES_STORAGE_KEY];
    return Array.isArray(raw) ? toUniqueDomains(raw) : [];
  }

  public addDomain(rawDomain: string): Promise<string[]> {
    const normalized = normalizeSiteHost(rawDomain);
    if (!normalized) {
      throw new Error('Invalid website domain.');
    }

    return this.update((domains: string[]): string[] => toUniqueDomains([...domains, normalized]));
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

  /**
   * Runs one sync at a time. Allowing a site triggers both the browser's permission event and the
   * popup's message, and overlapping syncs would both try to register the same script ID.
   */
  public syncRegisteredScripts(providedDomains?: string[]): Promise<void> {
    return this.syncs.run((): Promise<void> => this.applyRegisteredScripts(providedDomains));
  }

  private async applyRegisteredScripts(providedDomains?: string[]): Promise<void> {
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
    return this.writes.run(async (): Promise<string[]> => {
      const next = change(await this.listDomains());
      await chrome.storage.local.set({ [ALLOWED_SITES_STORAGE_KEY]: next });
      return next;
    });
  }
}
