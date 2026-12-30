import { afterEach, describe, expect, it, vi } from 'vitest';
import { SettingsService } from '@/services/storageService';

function stubStoredSettings(settings: unknown): void {
  vi.stubGlobal('chrome', {
    storage: { sync: { get: async (key: string) => ({ [key]: settings }) } },
  });
}

afterEach(() => vi.unstubAllGlobals());

describe('SettingsService', () => {
  it('keeps a supported language', async () => {
    stubStoredSettings({ targetLanguage: 'fr' });
    expect((await new SettingsService().getSettings()).targetLanguage).toBe('fr');
  });

  it('falls back to the default when the stored language was removed', async () => {
    stubStoredSettings({ targetLanguage: 'th', theme: 'dark' });
    expect(await new SettingsService().getSettings()).toMatchObject({
      targetLanguage: 'km',
      theme: 'dark',
    });
  });
});
