import { fetchWithTimeout, httpError } from '@/services/http';
import type { DictionaryData, WordDefinition, WordMeaning } from '@/types';

export interface IDictionaryProvider {
  lookup(word: string): Promise<DictionaryData | null>;
}

interface RawPhonetic {
  text?: string;
  audio?: string;
}

interface RawDefinition {
  definition?: string;
  example?: string;
}

interface RawMeaning {
  partOfSpeech?: string;
  definitions?: RawDefinition[];
}

interface RawDictionaryEntry {
  phonetic?: string;
  phonetics?: RawPhonetic[];
  meanings?: RawMeaning[];
}

const MAX_DEFINITIONS_PER_POS = 3;

export class FreeDictionaryService implements IDictionaryProvider {
  private readonly apiUrl: string;

  public constructor(apiUrl: string) {
    this.apiUrl = apiUrl;
  }

  public async lookup(word: string): Promise<DictionaryData | null> {
    const encoded = encodeURIComponent(word);
    const response = await fetchWithTimeout(`${this.apiUrl}/${encoded}`);

    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      throw httpError('Dictionary', response.status);
    }

    const rawEntries: unknown = await response.json();
    if (!Array.isArray(rawEntries) || rawEntries.length === 0) {
      return null;
    }

    return this.parseEntries(rawEntries as RawDictionaryEntry[]);
  }

  private parseEntries(entries: RawDictionaryEntry[]): DictionaryData {
    return {
      phonetic: this.extractPhonetic(entries),
      audioUrl: this.extractAudioUrl(entries),
      meanings: this.mergeMeanings(entries),
    };
  }

  private extractPhonetic(entries: RawDictionaryEntry[]): string | undefined {
    for (const entry of entries) {
      if (entry.phonetic && entry.phonetic.trim().length > 0) {
        return entry.phonetic.trim();
      }
      if (Array.isArray(entry.phonetics)) {
        const match = entry.phonetics.find(
          (item: RawPhonetic): boolean => typeof item.text === 'string' && item.text.trim().length > 0,
        );
        if (match?.text) {
          return match.text.trim();
        }
      }
    }
    return undefined;
  }

  private extractAudioUrl(entries: RawDictionaryEntry[]): string | undefined {
    for (const entry of entries) {
      if (!Array.isArray(entry.phonetics)) {
        continue;
      }
      const match = entry.phonetics.find(
        (item: RawPhonetic): boolean =>
          typeof item.audio === 'string' && item.audio.trim().startsWith('https://'),
      );
      if (match?.audio) {
        return match.audio.trim();
      }
    }
    return undefined;
  }

  private mergeMeanings(entries: RawDictionaryEntry[]): WordMeaning[] {
    const grouped = new Map<string, WordDefinition[]>();

    for (const entry of entries) {
      if (!Array.isArray(entry.meanings)) {
        continue;
      }
      for (const rawMeaning of entry.meanings) {
        const pos = (rawMeaning.partOfSpeech ?? 'other').trim().toLowerCase();
        const existing = grouped.get(pos) ?? [];
        const rawDefs = Array.isArray(rawMeaning.definitions) ? rawMeaning.definitions : [];

        for (const rawDef of rawDefs) {
          if (existing.length >= MAX_DEFINITIONS_PER_POS) {
            break;
          }
          if (typeof rawDef.definition !== 'string' || rawDef.definition.trim().length === 0) {
            continue;
          }
          const definitionText = rawDef.definition.trim();
          const alreadyExists = existing.some(
            (item: WordDefinition): boolean => item.definition === definitionText,
          );
          if (alreadyExists) {
            continue;
          }
          existing.push({
            definition: definitionText,
            example:
              typeof rawDef.example === 'string' && rawDef.example.trim().length > 0
                ? rawDef.example.trim()
                : undefined,
          });
        }

        if (existing.length > 0) {
          grouped.set(pos, existing);
        }
      }
    }

    const meanings: WordMeaning[] = [];
    for (const [partOfSpeech, definitions] of grouped.entries()) {
      meanings.push({ partOfSpeech, definitions });
    }
    return meanings;
  }
}
