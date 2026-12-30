import { beforeEach, describe, expect, it, vi } from 'vitest';
import { VocabularyService } from '@/services/storageService';
import type { SavedWord } from '@/types';

const entry = (word: string, extra: Partial<SavedWord> = {}): SavedWord => ({
  word,
  targetLanguage: 'km',
  savedAt: 1,
  ...extra,
});

describe('VocabularyService', () => {
  let service: VocabularyService;

  beforeEach(() => {
    const store: Record<string, unknown> = {};
    vi.stubGlobal('chrome', {
      storage: {
        local: {
          get: async (key: string) => ({ [key]: structuredClone(store[key]) }),
          set: async (items: Record<string, unknown>) => void Object.assign(store, items),
        },
      },
    });
    service = new VocabularyService();
  });

  it('fills in results that arrive after saving', async () => {
    await service.saveWord(entry('house'));
    await service.completeWord({ word: 'house', definition: 'A building.', partOfSpeech: 'noun' });
    await service.completeWord({ word: 'house', translation: 'ផ្ទះ', targetLanguage: 'km' });
    expect(await service.listWords()).toEqual([
      entry('house', { definition: 'A building.', partOfSpeech: 'noun', translation: 'ផ្ទះ' }),
    ]);
  });

  it('never overwrites a translation the reader edited', async () => {
    await service.saveWord(entry('house', { translation: 'my own' }));
    await service.completeWord({ word: 'house', translation: 'ផ្ទះ' });
    expect((await service.listWords())[0].translation).toBe('my own');
  });

  it('does not bring back a removed word', async () => {
    await service.saveWord(entry('house'));
    await service.removeWord('house');
    await service.completeWord({ word: 'house', translation: 'ផ្ទះ' });
    expect(await service.listWords()).toEqual([]);
  });

  it('keeps every word when saves overlap', async () => {
    await Promise.all(['one', 'two', 'three'].map((word) => service.saveWord(entry(word))));
    expect(await service.listWords()).toHaveLength(3);
  });
});
