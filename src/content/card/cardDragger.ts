import { moveWithinViewport, useRoomBelow } from '@/content/card/position';

export class CardDragger {
  private moved = false;
  private endDrag: (() => void) | null = null;

  public get hasMoved(): boolean {
    return this.moved;
  }

  public reset(): void {
    this.stop();
    this.moved = false;
  }

  public attach(header: HTMLElement, card: HTMLElement): void {
    header.addEventListener('mousedown', (event: MouseEvent): void => {
      const isOnButton = event.target instanceof Element && event.target.closest('button') !== null;
      if (event.button !== 0 || isOnButton) {
        return;
      }
      event.preventDefault();
      this.start(card, event);
    });
  }

  private start(card: HTMLElement, startEvent: MouseEvent): void {
    this.stop();

    const origin = card.getBoundingClientRect();
    const handleMouseMove = (event: MouseEvent): void => {
      moveWithinViewport(
        card,
        origin.left + event.clientX - startEvent.clientX,
        origin.top + event.clientY - startEvent.clientY,
      );
      this.moved = true;
    };
    const handleEnd = (): void => this.stop();

    card.classList.add('dragging');
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleEnd);
    window.addEventListener('blur', handleEnd);

    this.endDrag = (): void => {
      card.classList.remove('dragging');
      if (this.moved) {
        useRoomBelow(card);
      }
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleEnd);
      window.removeEventListener('blur', handleEnd);
    };
  }

  private stop(): void {
    this.endDrag?.();
    this.endDrag = null;
  }
}
