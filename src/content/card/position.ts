const VIEWPORT_MARGIN = 12;
const CARD_GAP = 10;
/** Enough to show the word, its translation and the start of the definition. */
const MIN_ROOM_BELOW = 200;
/** The translation is at the top of the card, so a tall card above the word puts it far away. */
const MAX_HEIGHT_ABOVE = 260;
const MIN_CARD_HEIGHT = 140;
/** The card's border and padding, so its text lines up with the start of the word. */
const CARD_TEXT_INSET = 17;

function clamp(value: number, size: number, viewportSize: number): number {
  const max = Math.max(VIEWPORT_MARGIN, viewportSize - size - VIEWPORT_MARGIN);
  return Math.max(VIEWPORT_MARGIN, Math.min(value, max));
}

export function moveWithinViewport(element: HTMLElement, left: number, top: number): void {
  const { width, height } = element.getBoundingClientRect();
  element.style.left = `${Math.round(clamp(left, width, window.innerWidth))}px`;
  element.style.top = `${Math.round(clamp(top, height, window.innerHeight))}px`;
}

export function keepInViewport(element: HTMLElement): void {
  const { left, top } = element.getBoundingClientRect();
  moveWithinViewport(element, left, top);
}

export function placeNear(element: HTMLElement, anchorRect: DOMRect, gap: number): void {
  const { width, height } = element.getBoundingClientRect();
  const left = anchorRect.left + anchorRect.width / 2 - width / 2;

  const spaceBelow = window.innerHeight - anchorRect.bottom;
  const fitsBelow = spaceBelow >= height + gap + VIEWPORT_MARGIN;
  const top = fitsBelow ? anchorRect.bottom + gap : anchorRect.top - height - gap;

  moveWithinViewport(element, left, top);
}

function limitHeight(card: HTMLElement, height: number): void {
  card.style.setProperty('--card-room', `${Math.round(Math.max(height, MIN_CARD_HEIGHT))}px`);
}

/**
 * The side depends only on where the word is, not on the card's size, so the card doesn't jump
 * to the other side when results arrive and it grows.
 */
export function placeCard(card: HTMLElement, wordRect: DOMRect): void {
  const roomAbove = wordRect.top - CARD_GAP - VIEWPORT_MARGIN;
  const roomBelow = window.innerHeight - wordRect.bottom - CARD_GAP - VIEWPORT_MARGIN;
  const goesBelow = roomBelow >= MIN_ROOM_BELOW || roomBelow >= roomAbove;

  limitHeight(card, goesBelow ? roomBelow : Math.min(roomAbove, MAX_HEIGHT_ABOVE));
  const top = goesBelow
    ? wordRect.bottom + CARD_GAP
    : wordRect.top - CARD_GAP - card.getBoundingClientRect().height;
  moveWithinViewport(card, wordRect.left - CARD_TEXT_INSET, top);
}

/** After a drag, lets the card use the free space under its new position. */
export function useRoomBelow(card: HTMLElement): void {
  limitHeight(card, window.innerHeight - card.getBoundingClientRect().top - VIEWPORT_MARGIN);
}
