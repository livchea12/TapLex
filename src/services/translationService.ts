import type { TargetLanguageCode, TranslationData } from '@/types';

export interface ITranslationProvider {
  translate(text: string, targetLanguage: TargetLanguageCode): Promise<TranslationData | null>;
}

const REQUEST_TIMEOUT_MS = 3000;

async function fetchWithTimeout(url: string, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timerId = setTimeout((): void => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timerId);
  }
}

export class GoogleTranslateService implements ITranslationProvider {
  public async translate(
    text: string,
    targetLanguage: TargetLanguageCode,
  ): Promise<TranslationData | null> {
    if (targetLanguage === 'none') {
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

    const url = `https://translate.googleapis.com/translate_a/single?${params.toString()}`;
    const response = await fetchWithTimeout(url, REQUEST_TIMEOUT_MS);

    if (!response.ok) {
      throw new Error(`Google Translate request failed with status ${response.status}`);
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

  private extractAlternatives(payload: unknown, primary: string): string[] {
    if (!Array.isArray(payload) || !Array.isArray(payload[5])) {
      return [];
    }

    const seen = new Set<string>([primary.trim().toLowerCase()]);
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
        const key = cleaned.toLowerCase();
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
  responseData?: {
    translatedText?: string;
  };
}

export class MyMemoryTranslationService implements ITranslationProvider {
  public async translate(
    text: string,
    targetLanguage: TargetLanguageCode,
  ): Promise<TranslationData | null> {
    if (targetLanguage === 'none') {
      return null;
    }

    const params = new URLSearchParams({
      q: text,
      langpair: `en|${targetLanguage}`,
    });

    const url = `https://api.mymemory.translated.net/get?${params.toString()}`;
    const response = await fetchWithTimeout(url, REQUEST_TIMEOUT_MS);

    if (!response.ok) {
      throw new Error(`MyMemory request failed with status ${response.status}`);
    }

    const data = (await response.json()) as MyMemoryResponse;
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

    for (const provider of this.providers) {
      try {
        const result = await provider.translate(text, targetLanguage);
        if (result && result.text.trim().length > 0) {
          return result;
        }
      } catch {
        // Fall through to the next configured provider.
      }
    }

    return null;
  }
}
