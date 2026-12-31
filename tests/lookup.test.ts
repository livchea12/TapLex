import { afterEach, describe, expect, it, vi } from 'vitest';
import { FreeDictionaryService } from '@/services/dictionaryService';
import { LookupError, toErrorCode } from '@/services/http';
import {
  FallbackTranslationService,
  MyMemoryTranslationService,
  type ITranslationProvider,
} from '@/services/translationService';
import type { TranslationData } from '@/types';

function stubFetch(status: number, body: unknown): void {
  vi.stubGlobal('fetch', async () => new Response(JSON.stringify(body), { status }));
}

afterEach(() => vi.unstubAllGlobals());

describe('MyMemoryTranslationService', () => {
  const service = new MyMemoryTranslationService('https://fallback.test/get');

  it('returns the translation', async () => {
    stubFetch(200, { responseData: { translatedText: 'ផ្ទះ' }, responseStatus: 200 });
    expect((await service.translate('house', 'km'))?.text).toBe('ផ្ទះ');
  });

  it('rejects error text sent with HTTP 200', async () => {
    stubFetch(200, {
      responseData: { translatedText: "'ZZ' IS AN INVALID TARGET LANGUAGE" },
      responseStatus: '403',
    });
    await expect(service.translate('house', 'km')).rejects.toMatchObject({ code: 'unavailable' });
  });

  it('reports a used-up quota as rate limiting', async () => {
    stubFetch(200, {
      responseData: { translatedText: 'MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS' },
      responseStatus: 429,
    });
    await expect(service.translate('house', 'km')).rejects.toMatchObject({ code: 'rate-limited' });
  });
});

describe('FallbackTranslationService', () => {
  const data: TranslationData = { text: 'ផ្ទះ', targetLanguage: 'km' };
  const failing: ITranslationProvider = {
    translate: () => Promise.reject(new LookupError('timeout', 'slow')),
  };
  const returning = (result: TranslationData | null): ITranslationProvider => ({
    translate: () => Promise.resolve(result),
  });

  it('uses the next provider when one fails', async () => {
    const service = new FallbackTranslationService([failing, returning(data)]);
    expect(await service.translate('house', 'km')).toEqual(data);
  });

  it('reports a failure instead of "not found"', async () => {
    const service = new FallbackTranslationService([failing, returning(null)]);
    await expect(service.translate('house', 'km')).rejects.toMatchObject({ code: 'timeout' });
  });

  it('returns null when every provider finds nothing', async () => {
    const service = new FallbackTranslationService([returning(null), returning(null)]);
    expect(await service.translate('house', 'km')).toBeNull();
  });
});

describe('FreeDictionaryService', () => {
  const service = new FreeDictionaryService('https://dictionary.test/en');

  it('treats 404 as "no entry"', async () => {
    stubFetch(404, {});
    expect(await service.lookup('zzz')).toBeNull();
  });

  it('treats 429 and 500 as failures', async () => {
    stubFetch(429, {});
    await expect(service.lookup('house')).rejects.toMatchObject({ code: 'rate-limited' });
    stubFetch(500, {});
    await expect(service.lookup('house')).rejects.toMatchObject({ code: 'unavailable' });
  });
});

describe('toErrorCode', () => {
  it('classifies fetch errors', () => {
    expect(toErrorCode(new DOMException('', 'TimeoutError'))).toBe('timeout');
    expect(toErrorCode(new TypeError('Failed to fetch'))).toBe('network');
    expect(toErrorCode(new SyntaxError('bad JSON'))).toBe('unavailable');
  });
});
