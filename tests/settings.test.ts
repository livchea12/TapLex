import { afterEach, describe, expect, it, vi } from 'vitest';
import { SettingsService, parseSettings } from '@/services/storageService';
import { DEFAULT_SETTINGS } from '@/types';

function stubStoredSettings(settings: unknown): void {
  vi.stubGlobal('chrome', {
    storage: { sync: { get: async (key: string) => ({ [key]: settings }) } },
  });
}

afterEach(() => vi.unstubAllGlobals());

describe('parseSettings', () => {
  it('uses the defaults for missing or broken data', () => {
    expect(parseSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('broken')).toEqual(DEFAULT_SETTINGS);
  });
});

describe('SettingsService', () => {
  it('keeps a supported language', async () => {
    stubStoredSettings({ targetLanguage: 'fr' });
    expect((await new SettingsService().getSettings()).targetLanguage).toBe('fr');
  });

  it('keeps both changes when two are saved at once', async () => {
    let stored: Record<string, unknown> = {};
    vi.stubGlobal('chrome', {
      storage: {
        sync: {
          get: async () => structuredClone(stored),
          set: async (items: Record<string, unknown>) => void (stored = { ...stored, ...items }),
        },
      },
    });
    const service = new SettingsService();
    await Promise.all([
      service.updateSettings({ targetLanguage: 'fr' }),
      service.updateSettings({ theme: 'dark' }),
    ]);
    expect(await service.getSettings()).toMatchObject({ targetLanguage: 'fr', theme: 'dark' });
  });

  it('falls back to the default when the stored language was removed', async () => {
    stubStoredSettings({ targetLanguage: 'th', theme: 'dark' });
    expect(await new SettingsService().getSettings()).toMatchObject({
      targetLanguage: 'km',
      theme: 'dark',
    });
  });
});
