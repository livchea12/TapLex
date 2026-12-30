import { fetchWithTimeout, httpError } from '@/services/http';
import { API_CONFIG } from '@/config/env';
import type { TargetLanguageCode, TranslationData } from '@/types';

export interface ITranslationProvider {
  translate(text: string, targetLanguage: TargetLanguageCode): Promise<TranslationData | null>;
}

export class GoogleTranslateService implements ITranslationProvider {
  public async translate(
    text: string,
    targetLanguage: TargetLanguageCode,
  ): Promise<TranslationData | null> {
    if (targetLanguage === 'none' || !API_CONFIG.translateApiUrl) {
      return null;
    }

    const params = new URLSearchParams({
      client: 'gtx',
      sl: 'en',
      tl: targetLanguage,
      q: text,
    });
    params.append('dt', 't');
    params.append('dt', 'at');

    const url = `${API_CONFIG.translateApiUrl}?${params.toString()}`;
    const response = await fetchWithTimeout(url);

    if (!response.ok) {
      throw httpError('Google Translate', response.status);
    }

    const payload: unknown = await response.json();
    const translated = this.extractTranslatedText(payload);

    if (!translated) {
      return null;
    }

    const isShortInput = !/\s/.test(text.trim()) || text.trim().length <= 30;
    const alternatives = isShortInput ? this.extractAlternatives(payload, translated) : [];

    return {
      text: translated,
      alternatives: alternatives.length > 0 ? alternatives : undefined,
      targetLanguage,
      provider: 'Google Translate',
    };
  }

  private extractTranslatedText(payload: unknown): string | null {
    if (!Array.isArray(payload) || !Array.isArray(payload[0])) {
      return null;
    }

    const segments = payload[0] as unknown[];
    const parts: string[] = [];

    for (const segment of segments) {
      if (Array.isArray(segment) && typeof segment[0] === 'string') {
        parts.push(segment[0]);
      }
    }

    const joined = parts.join('').trim();
    return joined.length > 0 ? joined : null;
  }

  private normalizeForCompare(value: string): string {
    return value
      .normalize('NFC')
      .replace(/[\u200B-\u200D\uFEFF]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  private extractAlternatives(payload: unknown, primary: string): string[] {
    if (!Array.isArray(payload) || !Array.isArray(payload[5])) {
      return [];
    }

    const seen = new Set<string>([this.normalizeForCompare(primary)]);
    const alternatives: string[] = [];
    const groups = payload[5] as unknown[];

    for (const group of groups) {
      if (!Array.isArray(group) || !Array.isArray(group[2])) {
        continue;
      }
      const candidates = group[2] as unknown[];
      for (const candidate of candidates) {
        if (!Array.isArray(candidate) || typeof candidate[0] !== 'string') {
          continue;
        }
        const cleaned = candidate[0].trim();
        const key = this.normalizeForCompare(cleaned);
        if (cleaned.length > 0 && !seen.has(key)) {
          seen.add(key);
          alternatives.push(cleaned);
          if (alternatives.length >= 3) {
            return alternatives;
          }
        }
      }
    }

    return alternatives;
  }
}

interface MyMemoryResponse {
  /** Real status of the request. Sent as a number or a string, often alongside HTTP 200. */
  responseStatus?: number | string;
  quotaFinished?: boolean | null;
  responseData?: {
    translatedText?: string;
  };
}

export class MyMemoryTranslationService implements ITranslationProvider {
  public async translate(
    text: string,
    targetLanguage: TargetLanguageCode,
  ): Promise<TranslationData | null> {
    if (targetLanguage === 'none' || !API_CONFIG.myMemoryApiUrl) {
      return null;
    }

    const params = new URLSearchParams({
      q: text,
      langpair: `en|${targetLanguage}`,
    });

    const url = `${API_CONFIG.myMemoryApiUrl}?${params.toString()}`;
    const response = await fetchWithTimeout(url);

    if (!response.ok) {
      throw httpError('MyMemory', response.status);
    }

    const data = (await response.json()) as MyMemoryResponse;

    // MyMemory puts its error text in `translatedText`, so check the status before trusting it.
    if (data.quotaFinished) {
      throw httpError('MyMemory', 429);
    }
    const status = Number(data.responseStatus ?? 200);
    if (status !== 200) {
      throw httpError('MyMemory', status);
    }

    const translated = data.responseData?.translatedText?.trim();

    if (!translated) {
      return null;
    }

    return {
      text: translated,
      targetLanguage,
      provider: 'MyMemory',
    };
  }
}

export class FallbackTranslationService implements ITranslationProvider {
  private readonly providers: readonly ITranslationProvider[];

  public constructor(providers: readonly ITranslationProvider[]) {
    this.providers = providers;
  }

  public async translate(
    text: string,
    targetLanguage: TargetLanguageCode,
  ): Promise<TranslationData | null> {
    if (targetLanguage === 'none') {
      return null;
    }

    let firstError: unknown = null;

    for (const provider of this.providers) {
      try {
        const result = await provider.translate(text, targetLanguage);
        if (result && result.text.trim().length > 0) {
          return result;
        }
      } catch (error: unknown) {
        // Try the next provider, but remember the failure so it isn't reported as "not found".
        firstError ??= error;
      }
    }

    if (firstError !== null) {
      throw firstError;
    }
    return null;
  }
}
