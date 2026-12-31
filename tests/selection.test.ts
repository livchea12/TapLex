// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from 'vitest';
import { extractSelectedPhrase, extractSelectedWord } from '@/content/wordExtractor';

const SENTENCE = 'Others travelled with their goods, while the government’s well-known elite stayed.';

/** Selects the text between the two | marks. */
function highlight(marked: string): void {
  const [before, selected] = marked.split('|');
  document.body.innerHTML = `<p>${SENTENCE}</p>`;
  const text = document.querySelector('p')?.firstChild as Text;
  expect(marked.replaceAll('|', '')).toBe(SENTENCE);
  window
    .getSelection()
    ?.setBaseAndExtent(text, before.length, text, before.length + selected.length);
}

beforeAll(() => {
  // jsdom has no layout, and an empty rectangle means "nothing is selected".
  Range.prototype.getBoundingClientRect = () => new DOMRect(100, 100, 50, 20);
});

describe('highlighting a phrase', () => {
  it.each([
    ['a missed last letter', 'Others |travelled with their good|s, while the government’s well-known elite stayed.', 'travelled with their goods'],
    ['a missed first letter', 'Others t|ravelled with their goods|, while the government’s well-known elite stayed.', 'travelled with their goods'],
    ['an extra letter after it', 'Others |travelled with their goods, w|hile the government’s well-known elite stayed.', 'travelled with their goods,'],
    ['an extra letter before it', 'Other|s travelled with| their goods, while the government’s well-known elite stayed.', 'travelled with'],
    ['exact edges', 'Others |travelled with| their goods, while the government’s well-known elite stayed.', 'travelled with'],
  ])('handles %s', (_name, marked, expected) => {
    highlight(marked);
    expect(extractSelectedPhrase()?.phrase).toBe(expected);
  });

  it('becomes a word lookup when only one whole word is left', () => {
    highlight('Others travelled with their |goods, w|hile the government’s well-known elite stayed.');
    expect(extractSelectedPhrase()).toBeNull();
    expect(extractSelectedWord()).toMatchObject({ word: 'goods', fullWord: undefined });
  });
});

describe('highlighting a word', () => {
  it.each([
    ['Others travelled with their |good|s, while the government’s well-known elite stayed.', 'good', 'goods'],
    ['Others travelled with their g|oods|, while the government’s well-known elite stayed.', 'oods', 'goods'],
    ['Others travelled with their |goods|, while the government’s well-known elite stayed.', 'goods', undefined],
    ['Others travelled with their goods, while the |government|’s well-known elite stayed.', 'government', undefined],
    ['Others travelled with their goods, while the government’s well-|known| elite stayed.', 'known', 'well-known'],
  ])('%s', (marked, word, fullWord) => {
    highlight(marked);
    expect(extractSelectedWord()).toMatchObject({ word, fullWord });
  });
});
