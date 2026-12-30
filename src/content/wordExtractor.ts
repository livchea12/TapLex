import { normalizePhrase, normalizeWord } from '@/types';

export interface ExtractedWord {
  word: string;
  rect: DOMRect;
  contextSentence?: string;
}

export interface ExtractedPhrase {
  phrase: string;
  rect: DOMRect;
}

const WORD_CHAR_PATTERN = /[a-zA-Z'-]/;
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

export function extractSelectedWord(): ExtractedWord | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
    return null;
  }

  const rawText = selection.toString().trim();
  if (/\s/.test(rawText)) {
    return null;
  }

  const word = normalizeWord(rawText);
  if (!word) {
    return null;
  }

  const range = selection.getRangeAt(0);
  const rect = range.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) {
    return null;
  }

  return {
    word,
    rect,
    contextSentence: extractContextSentence(range, word),
  };
}

export function extractSelectedPhrase(): ExtractedPhrase | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
    return null;
  }

  const phrase = normalizePhrase(selection.toString());
  if (!phrase || !/\s/.test(phrase)) {
    return null;
  }

  const range = selection.getRangeAt(0);
  const rect = range.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) {
    return null;
  }

  return { phrase, rect };
}

export function extractWordAtPoint(clientX: number, clientY: number): ExtractedWord | null {
  const range = createCaretRange(clientX, clientY);
  if (!range || range.startContainer.nodeType !== Node.TEXT_NODE) {
    return null;
  }

  const textNode = range.startContainer as Text;
  const text = textNode.textContent ?? '';
  let offset = range.startOffset;

  if (offset >= text.length && offset > 0) {
    offset = text.length - 1;
  }

  if (offset < 0 || offset >= text.length || !WORD_CHAR_PATTERN.test(text[offset])) {
    return null;
  }

  let start = offset;
  while (start > 0 && WORD_CHAR_PATTERN.test(text[start - 1])) {
    start -= 1;
  }

  let end = offset;
  while (end < text.length && WORD_CHAR_PATTERN.test(text[end])) {
    end += 1;
  }

  const word = normalizeWord(text.slice(start, end));
  if (!word) {
    return null;
  }

  const wordRange = document.createRange();
  wordRange.setStart(textNode, start);
  wordRange.setEnd(textNode, end);
  const rect = wordRange.getBoundingClientRect();

  if (rect.width === 0 && rect.height === 0) {
    return null;
  }

  return {
    word,
    rect,
    contextSentence: extractContextSentence(wordRange, word),
  };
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

  let offset = -1;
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

interface CaretPositionLike {
  offsetNode: Node;
  offset: number;
}

type DocumentWithCaret = Document & {
  caretRangeFromPoint?: (x: number, y: number) => Range | null;
  caretPositionFromPoint?: (x: number, y: number) => CaretPositionLike | null;
};

function createCaretRange(clientX: number, clientY: number): Range | null {
  const doc = document as DocumentWithCaret;

  if (typeof doc.caretRangeFromPoint === 'function') {
    return doc.caretRangeFromPoint(clientX, clientY);
  }

  if (typeof doc.caretPositionFromPoint === 'function') {
    const pos = doc.caretPositionFromPoint(clientX, clientY);
    if (!pos) {
      return null;
    }
    const range = document.createRange();
    range.setStart(pos.offsetNode, pos.offset);
    range.setEnd(pos.offsetNode, pos.offset);
    return range;
  }

  return null;
}
