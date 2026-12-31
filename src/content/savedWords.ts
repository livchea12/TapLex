import { sendRuntimeMessage } from '@/services/messaging';
import type {
  RuntimeResponse,
  SavedWord,
  SavedWordDetails,
  WordLookupResult,
  WordMeaning,
} from '@/types';

export function describeFirstSense(
  meanings: WordMeaning[],
): Pick<SavedWord, 'partOfSpeech' | 'definition' | 'example'> {
  const firstMeaning = meanings[0];
  const firstDef = firstMeaning?.definitions[0];
  return {
    partOfSpeech: firstMeaning?.partOfSpeech,
    definition: firstDef?.definition,
    example: firstDef?.example,
  };
}

export class SavedWords {
  private keys = new Set<string>();

  public replaceAll(words: SavedWord[]): void {
    this.keys = new Set(words.map((item: SavedWord): string => item.word.toLowerCase()));
  }

  public has(word: string): boolean {
    return this.keys.has(word.toLowerCase());
  }

  /** Adds results that arrived after the word was saved, even if its card is already closed. */
  public complete(details: SavedWordDetails): void {
    if (this.has(details.word)) {
      void sendRuntimeMessage({ type: 'COMPLETE_SAVED_WORD', payload: details });
    }
  }

  public async chooseTranslation(
    word: string,
    translation: string,
  ): Promise<RuntimeResponse<SavedWord[]> | null> {
    return this.has(word)
      ? sendRuntimeMessage({
          type: 'UPDATE_SAVED_WORD_TRANSLATION',
          payload: { word, translation },
        })
      : null;
  }

  public async toggle(result: WordLookupResult): Promise<RuntimeResponse<SavedWord[]>> {
    const wasSaved = this.has(result.word);

    // Update the set before the write finishes, so results that arrive meanwhile are still added.
    this.mark(result.word, !wasSaved);
    const response = await (wasSaved ? this.remove(result.word) : this.save(result));
    if (!response.ok) {
      this.mark(result.word, wasSaved);
    }
    return response;
  }

  private mark(word: string, saved: boolean): void {
    if (saved) {
      this.keys.add(word.toLowerCase());
    } else {
      this.keys.delete(word.toLowerCase());
    }
  }

  private remove(word: string): Promise<RuntimeResponse<SavedWord[]>> {
    return sendRuntimeMessage({ type: 'REMOVE_SAVED_WORD', payload: { word } });
  }

  private save(result: WordLookupResult): Promise<RuntimeResponse<SavedWord[]>> {
    return sendRuntimeMessage({
      type: 'SAVE_WORD',
      payload: {
        word: result.word,
        phonetic: result.phonetic,
        ...describeFirstSense(result.meanings),
        translation: result.translation?.text,
        targetLanguage: result.translation?.targetLanguage,
        savedAt: Date.now(),
      },
    });
  }
}
