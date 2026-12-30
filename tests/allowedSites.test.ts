import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AllowedSitesService,
  DYNAMIC_SCRIPT_ID,
  domainToMatchPatterns,
  extractDomainsFromOrigins,
  normalizeSiteHost,
} from '@/services/allowedSitesService';

describe('normalizeSiteHost', () => {
  it('strips www. and lowercases http(s) URLs', () => {
    expect(normalizeSiteHost('https://WWW.BBC.com/news/world-123')).toBe('bbc.com');
    expect(normalizeSiteHost('http://edition.cnn.com/2026/article')).toBe('edition.cnn.com');
    expect(normalizeSiteHost('www.reuters.com')).toBe('reuters.com');
  });

  it('rejects browser-internal and non-http(s) URLs', () => {
    expect(normalizeSiteHost('chrome://extensions')).toBeNull();
    expect(normalizeSiteHost('brave://settings')).toBeNull();
    expect(normalizeSiteHost('about:blank')).toBeNull();
    expect(normalizeSiteHost('file:///C:/Users/test.html')).toBeNull();
    expect(normalizeSiteHost('')).toBeNull();
  });
});

describe('domainToMatchPatterns', () => {
  it('produces explicit https and http apex and www match patterns', () => {
    expect(domainToMatchPatterns('https://www.bbc.com/news')).toEqual([
      'https://bbc.com/*',
      'https://www.bbc.com/*',
      'http://bbc.com/*',
      'http://www.bbc.com/*',
    ]);
  });
});

describe('extractDomainsFromOrigins', () => {
  it('extracts deduplicated normalized domains from granted origin patterns', () => {
    expect(
      extractDomainsFromOrigins([
        'https://bbc.com/*',
        'https://www.bbc.com/*',
        'http://bbc.com/*',
        'https://www.reuters.com/*',
      ]),
    ).toEqual(['bbc.com', 'reuters.com']);
  });
});

describe('AllowedSitesService', () => {
  let service: AllowedSitesService;
  let registerSpy: ReturnType<typeof vi.fn>;
  let updateSpy: ReturnType<typeof vi.fn>;
  let unregisterSpy: ReturnType<typeof vi.fn>;
  let getRegisteredSpy: ReturnType<typeof vi.fn>;
  let containsPermissionSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    const store: Record<string, unknown> = {};
    registerSpy = vi.fn(async () => undefined);
    updateSpy = vi.fn(async () => undefined);
    unregisterSpy = vi.fn(async () => undefined);
    getRegisteredSpy = vi.fn(async () => []);
    containsPermissionSpy = vi.fn(async () => true);

    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: async (key: string) => ({ [key]: structuredClone(store[key]) }),
          set: async (items: Record<string, unknown>) => void Object.assign(store, items),
        },
      },
      scripting: {
        getRegisteredContentScripts: getRegisteredSpy,
        registerContentScripts: registerSpy,
        updateContentScripts: updateSpy,
        unregisterContentScripts: unregisterSpy,
      },
      permissions: {
        contains: containsPermissionSpy,
      },
    });

    service = new AllowedSitesService();
  });

  it('adds, deduplicates, and removes domains in chrome.storage.local', async () => {
    await service.addDomain('https://www.bbc.com/news');
    await service.addDomain('bbc.com');
    await service.addDomain('reuters.com');
    expect(await service.listDomains()).toEqual(['bbc.com', 'reuters.com']);
    expect(await service.isAllowed('https://www.bbc.com/sport')).toBe(true);
    expect(await service.isAllowed('https://mail.google.com/')).toBe(false);

    await service.removeDomain('bbc.com');
    expect(await service.listDomains()).toEqual(['reuters.com']);
  });

  it('keeps every domain when concurrent adds overlap', async () => {
    await Promise.all([
      service.addDomain('bbc.com'),
      service.addDomain('reuters.com'),
      service.addDomain('theguardian.com'),
    ]);
    expect(await service.listDomains()).toEqual(['bbc.com', 'reuters.com', 'theguardian.com']);
  });

  it('registers, updates, and unregisters the dynamic content script', async () => {
    await service.addDomain('bbc.com');
    await service.syncRegisteredScripts();
    expect(registerSpy).toHaveBeenCalledWith([
      {
        id: DYNAMIC_SCRIPT_ID,
        matches: [
          'https://bbc.com/*',
          'https://www.bbc.com/*',
          'http://bbc.com/*',
          'http://www.bbc.com/*',
        ],
        js: ['content.js'],
        runAt: 'document_idle',
        persistAcrossSessions: true,
      },
    ]);

    getRegisteredSpy.mockResolvedValueOnce([{ id: DYNAMIC_SCRIPT_ID }]);
    await service.addDomain('reuters.com');
    await service.syncRegisteredScripts();
    expect(updateSpy).toHaveBeenCalledTimes(1);

    getRegisteredSpy.mockResolvedValueOnce([{ id: DYNAMIC_SCRIPT_ID }]);
    await service.removeDomain('bbc.com');
    await service.removeDomain('reuters.com');
    await service.syncRegisteredScripts();
    expect(unregisterSpy).toHaveBeenCalledWith({ ids: [DYNAMIC_SCRIPT_ID] });
  });

  it('prunes domains whose browser host permission was revoked', async () => {
    await service.addDomain('bbc.com');
    await service.addDomain('reuters.com');
    containsPermissionSpy.mockImplementation(
      async ({ origins }: { origins: string[] }) => origins.includes('https://bbc.com/*'),
    );

    const remaining = await service.pruneRevokedPermissions();
    expect(remaining).toEqual(['bbc.com']);
    expect(await service.listDomains()).toEqual(['bbc.com']);
  });
});
