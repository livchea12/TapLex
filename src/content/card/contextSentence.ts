import { straightenApostrophes } from '@/text/normalize';
import { createElement } from '@/ui/dom';

export function buildHighlightedSentence(sentence: string, word: string): HTMLParagraphElement {
  const p = createElement('p', 'taplex-context-sentence');

  // Whole words only, so "art" isn't highlighted inside "party". `word` is letters, ' and -.
  const pattern = new RegExp(`(?<!\\p{L})${word}(?!\\p{L})`, 'iu');
  const start = straightenApostrophes(sentence).search(pattern);
  if (start === -1) {
    p.textContent = sentence;
    return p;
  }

  const end = start + word.length;
  p.append(
    sentence.slice(0, start),
    createElement('mark', '', sentence.slice(start, end)),
    sentence.slice(end),
  );
  return p;
}
