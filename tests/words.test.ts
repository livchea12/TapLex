import { describe, expect, it } from 'vitest';
import { findWordBounds } from '@/content/wordExtractor';
import { normalizeWord } from '@/text/normalize';

describe('normalizeWord', () => {
  it.each([
    ['Election', 'election'],
    ['“quoted,”', 'quoted'],
    ['don’t', "don't"],
    ["don't", "don't"],
    ['café', 'café'],
    ['cafe\u0301', 'café'],
    ['well-known', 'well-known'],
    ['government’s', 'government'],
    ['governments’', 'governments'],
    ['it’s', "it's"],
    ['let’s', "let's"],
  ])('%s -> %s', (raw, expected) => {
    expect(normalizeWord(raw)).toBe(expected);
  });

  it.each(['', 'a', '2024', 'ខ្មែរ', 'two words', 'x'.repeat(49)])('rejects %j', (raw) => {
    expect(normalizeWord(raw)).toBeNull();
  });
});

describe('findWordBounds', () => {
  const wordAt = (text: string, offset: number): string | null => {
    const bounds = findWordBounds(text, offset);
    return bounds && text.slice(bounds.start, bounds.end);
  };

  it('finds the word around the caret', () => {
    expect(wordAt('the election today', 6)).toBe('election');
  });

  it('finds the word when the caret is after its last letter', () => {
    expect(wordAt('the election today', 12)).toBe('election');
    expect(wordAt('the election.', 12)).toBe('election');
    expect(wordAt('election', 8)).toBe('election');
  });

  it('keeps curly apostrophes and accents inside the word', () => {
    expect(wordAt('they don’t know', 6)).toBe('don’t');
    expect(wordAt('a café there', 3)).toBe('café');
  });

  it('returns null away from words', () => {
    expect(wordAt('one   two', 5)).toBeNull();
    expect(wordAt('', 0)).toBeNull();
  });
});
