import type { IDictionaryProvider } from '@/services/dictionaryService';
import type { ITranslationProvider } from '@/services/translationService';
import {
  normalizePhrase,
  normalizeWord,
  type DictionaryData,
  type TargetLanguageCode,
  type TranslationData,
} from '@/types';

export class WordLookupService {
  private readonly dictionaryProvider: IDictionaryProvider;
  private readonly translationProvider: ITranslationProvider;

  public constructor(
    dictionaryProvider: IDictionaryProvider,
    translationProvider: ITranslationProvider,
  ) {
    this.dictionaryProvider = dictionaryProvider;
    this.translationProvider = translationProvider;
  }

  public async lookupDictionary(rawWord: string): Promise<DictionaryData | null> {
    const word = normalizeWord(rawWord);
    if (!word) {
      throw new Error('Please select a valid English word.');
    }
    return this.dictionaryProvider.lookup(word);
  }

  public async lookupTranslation(
    rawText: string,
    targetLanguage: TargetLanguageCode,
  ): Promise<TranslationData | null> {
    const text = normalizePhrase(rawText);
    if (!text) {
      throw new Error('Please select valid English text to translate.');
    }
    if (targetLanguage === 'none') {
      return null;
    }
    return this.translationProvider.translate(text, targetLanguage);
  }
}
