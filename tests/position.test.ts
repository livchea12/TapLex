// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { placeCard } from '@/content/card/position';

const SCREEN_HEIGHT = 680;
const LINE_HEIGHT = 24;

/** jsdom has no layout, so this card reports the size it would have with `contentHeight`. */
function createCard(contentHeight: number): HTMLElement {
  const card = document.createElement('div');
  card.getBoundingClientRect = (): DOMRect => {
    const room = parseFloat(card.style.getPropertyValue('--card-room'));
    const top = parseFloat(card.style.top);
    return new DOMRect(0, top, 350, Math.min(contentHeight, room, 460));
  };
  return card;
}

function place(card: HTMLElement, wordTop: number, wordLeft = 400): DOMRect {
  placeCard(card, new DOMRect(wordLeft, wordTop, 70, LINE_HEIGHT));
  return card.getBoundingClientRect();
}

describe('placeCard', () => {
  beforeEach(() => {
    window.innerHeight = SCREEN_HEIGHT;
    window.innerWidth = 1366;
  });

  it('never covers the word and stays on screen, wherever the word is', () => {
    for (let wordTop = 0; wordTop <= SCREEN_HEIGHT - LINE_HEIGHT; wordTop += 10) {
      const { top, bottom } = place(createCard(460), wordTop);
      expect(bottom <= wordTop || top >= wordTop + LINE_HEIGHT).toBe(true);
      expect(top).toBeGreaterThanOrEqual(12);
      expect(bottom).toBeLessThanOrEqual(SCREEN_HEIGHT - 12);
    }
  });

  it('stays on the same side when results make the card grow', () => {
    for (let wordTop = 0; wordTop <= SCREEN_HEIGHT - LINE_HEIGHT; wordTop += 10) {
      const isBelow = (contentHeight: number): boolean =>
        place(createCard(contentHeight), wordTop).top > wordTop;
      expect(isBelow(120)).toBe(isBelow(460));
    }
  });

  it('lines its text up with the word, and shifts left near the right edge', () => {
    const card = createCard(300);
    place(card, 100, 400);
    expect(card.style.left).toBe('383px');
    place(card, 100, 1300);
    expect(card.style.left).toBe('1004px');
  });
});
