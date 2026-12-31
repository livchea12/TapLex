import { normalizePhrase, normalizeWord } from '@/text/normalize';

export interface ExtractedWord {
  word: string;
  /** Set when only part of a word was highlighted, like "goods" for "good". */
  fullWord?: string;
  rect: DOMRect;
  contextSentence?: string;
}

export interface ExtractedPhrase {
  phrase: string;
  rect: DOMRect;
}

const WORD_CHAR_PATTERN = /[\p{Script=Latin}\p{M}'\u2018\u2019\u02BC-]/u;
const HIT_TOLERANCE_PX = 2;
const BLOCK_TAGS = new Set<string>([
  'P',
  'LI',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'BLOCKQUOTE',
  'FIGCAPTION',
  'TD',
  'TH',
  'DD',
  'DT',
  'ARTICLE',
  'SECTION',
  'DIV',
]);
const MAX_CONTEXT_SENTENCE_LENGTH = 360;

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) {
    return false;
  }

  const tagName = target.tagName.toLowerCase();
  if (tagName === 'input' || tagName === 'textarea' || tagName === 'select') {
    return true;
  }

  if (target instanceof HTMLElement && target.isContentEditable) {
    return true;
  }

  return target.closest('[contenteditable="true"]') !== null;
}

/** The word that a selection edge cuts through, or null when the edge is between words. */
function findCutWord(node: Node, offset: number): { start: number; end: number } | null {
  if (!(node instanceof Text)) {
    return null;
  }
  const isCut =
    WORD_CHAR_PATTERN.test(node.data.charAt(offset - 1)) &&
    WORD_CHAR_PATTERN.test(node.data.charAt(offset));
  return isCut ? findWordBounds(node.data, offset) : null;
}

/**
 * Completes a word at either end of a phrase when at least half of it was highlighted, and drops
 * it otherwise. Moves the range and returns the matching text.
 */
function snapToWholeWords(range: Range, text: string): string {
  const { startContainer, startOffset, endContainer, endOffset } = range;
  const first = findCutWord(startContainer, startOffset);
  const last = findCutWord(endContainer, endOffset);
  let snapped = text;

  if (last) {
    const selectedLength = endOffset - last.start;
    if (selectedLength * 2 >= last.end - last.start) {
      snapped += (endContainer as Text).data.slice(endOffset, last.end);
      range.setEnd(endContainer, last.end);
    } else {
      snapped = snapped.slice(0, -selectedLength);
      range.setEnd(endContainer, last.start);
    }
  }
  if (first) {
    const selectedLength = first.end - startOffset;
    if (selectedLength * 2 >= first.end - first.start) {
      snapped = (startContainer as Text).data.slice(first.start, startOffset) + snapped;
      range.setStart(startContainer, first.start);
    } else {
      snapped = snapped.slice(selectedLength);
      range.setStart(startContainer, first.end);
    }
  }
  return snapped;
}

function readSelection(): { text: string; range: Range; rect: DOMRect } | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
    return null;
  }

  const range = selection.getRangeAt(0).cloneRange();
  const rawText = selection.toString();
  const isPhrase = /\s/.test(rawText.trim());
  const text = (isPhrase ? snapToWholeWords(range, rawText) : rawText).trim();

  const rect = range.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) {
    return null;
  }
  return { text, range, rect };
}

function findFullWord({ startContainer, startOffset, endContainer, endOffset }: Range): string | null {
  const first = findCutWord(startContainer, startOffset);
  const last = findCutWord(endContainer, endOffset);
  if (startContainer !== endContainer || (!first && !last)) {
    return null;
  }
  const { data } = startContainer as Text;
  return normalizeWord(data.slice(first?.start ?? startOffset, last?.end ?? endOffset));
}

export function extractSelectedWord(): ExtractedWord | null {
  const selected = readSelection();
  if (!selected || /\s/.test(selected.text)) {
    return null;
  }

  const word = normalizeWord(selected.text);
  if (!word) {
    return null;
  }
  const fullWord = findFullWord(selected.range);
  return {
    word,
    fullWord: fullWord && fullWord !== word ? fullWord : undefined,
    rect: selected.rect,
    contextSentence: extractContextSentence(selected.range, word),
  };
}

export function extractSelectedPhrase(): ExtractedPhrase | null {
  const selected = readSelection();
  const phrase = selected && normalizePhrase(selected.text);
  if (!phrase || !/\s/.test(phrase)) {
    return null;
  }
  return { phrase, rect: selected.rect };
}

export function extractWordAtPoint(clientX: number, clientY: number): ExtractedWord | null {
  const range = document.caretRangeFromPoint(clientX, clientY);
  if (!range || range.startContainer.nodeType !== Node.TEXT_NODE) {
    return null;
  }

  const textNode = range.startContainer as Text;
  const text = textNode.textContent ?? '';
  const bounds = findWordBounds(text, range.startOffset);
  if (!bounds) {
    return null;
  }

  const word = normalizeWord(text.slice(bounds.start, bounds.end));
  if (!word) {
    return null;
  }

  const wordRange = document.createRange();
  wordRange.setStart(textNode, bounds.start);
  wordRange.setEnd(textNode, bounds.end);

  // The browser returns the nearest caret even for clicks on blank space, so confirm the hit.
  const isHit = Array.from(wordRange.getClientRects()).some(
    (box: DOMRect): boolean =>
      clientX >= box.left - HIT_TOLERANCE_PX &&
      clientX <= box.right + HIT_TOLERANCE_PX &&
      clientY >= box.top - HIT_TOLERANCE_PX &&
      clientY <= box.bottom + HIT_TOLERANCE_PX,
  );
  if (!isHit) {
    return null;
  }

  const rect = wordRange.getBoundingClientRect();

  return {
    word,
    rect,
    contextSentence: extractContextSentence(wordRange, word),
  };
}

/**
 * Finds the word touching a caret offset. A click on the right half of a word's last letter puts
 * the caret after it, so the character before the caret counts too.
 */
export function findWordBounds(
  text: string,
  caretOffset: number,
): { start: number; end: number } | null {
  const isWordChar = (index: number): boolean =>
    index >= 0 && index < text.length && WORD_CHAR_PATTERN.test(text[index]);

  if (!isWordChar(caretOffset) && !isWordChar(caretOffset - 1)) {
    return null;
  }

  let start = caretOffset;
  while (isWordChar(start - 1)) {
    start -= 1;
  }

  let end = caretOffset;
  while (isWordChar(end)) {
    end += 1;
  }

  return { start, end };
}

function findBlockAncestor(node: Node): HTMLElement | null {
  let current: Node | null =
    node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;

  while (current instanceof HTMLElement) {
    if (BLOCK_TAGS.has(current.tagName)) {
      return current;
    }
    current = current.parentElement;
  }
  return null;
}

function extractContextSentence(wordRange: Range, word: string): string | undefined {
  const block = findBlockAncestor(wordRange.startContainer);
  if (!block) {
    return undefined;
  }

  const fullText = (block.textContent ?? '').replace(/\s+/g, ' ').trim();
  if (fullText.length <= word.length + 3 || !/\s/.test(fullText)) {
    return undefined;
  }

  let offset: number;
  try {
    const prefixRange = document.createRange();
    prefixRange.setStart(block, 0);
    prefixRange.setEnd(wordRange.startContainer, wordRange.startOffset);
    offset = prefixRange.toString().replace(/\s+/g, ' ').trimStart().length;
  } catch {
    offset = fullText.toLowerCase().indexOf(word.toLowerCase());
  }

  if (offset < 0 || offset > fullText.length) {
    offset = fullText.toLowerCase().indexOf(word.toLowerCase());
  }
  if (offset < 0) {
    return undefined;
  }

  let sentenceStart = 0;
  for (let i = Math.min(offset - 1, fullText.length - 1); i >= 1; i -= 1) {
    const ch = fullText[i];
    if ((ch === '.' || ch === '!' || ch === '?') && /\s/.test(fullText[i + 1] ?? '')) {
      sentenceStart = i + 2;
      break;
    }
  }

  let sentenceEnd = fullText.length;
  for (let i = offset; i < fullText.length; i += 1) {
    const ch = fullText[i];
    if (ch === '.' || ch === '!' || ch === '?') {
      const nextCh = fullText[i + 1];
      if (!nextCh || /\s/.test(nextCh) || nextCh === '"' || nextCh === '”' || nextCh === ')') {
        sentenceEnd = i + 1;
        break;
      }
    }
  }

  let sentence = fullText.slice(sentenceStart, sentenceEnd).trim();

  if (sentence.length > MAX_CONTEXT_SENTENCE_LENGTH) {
    const relativeOffset = Math.max(0, offset - sentenceStart);
    const half = Math.floor(MAX_CONTEXT_SENTENCE_LENGTH / 2);
    let sliceStart = Math.max(0, relativeOffset - half);
    let sliceEnd = Math.min(sentence.length, sliceStart + MAX_CONTEXT_SENTENCE_LENGTH);

    if (sliceStart > 0) {
      const nextSpace = sentence.indexOf(' ', sliceStart);
      if (nextSpace !== -1 && nextSpace < relativeOffset) {
        sliceStart = nextSpace + 1;
      }
    }
    if (sliceEnd < sentence.length) {
      const prevSpace = sentence.lastIndexOf(' ', sliceEnd);
      if (prevSpace > relativeOffset) {
        sliceEnd = prevSpace;
      }
    }
    sentence = sentence.slice(sliceStart, sliceEnd).trim();
  }

  const normalized = normalizePhrase(sentence);
  if (!normalized || !/\s/.test(normalized)) {
    return undefined;
  }

  return normalized;
}
