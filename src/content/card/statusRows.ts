import type { LookupErrorCode } from '@/types';
import { createButton, createElement } from '@/ui/dom';

export type LookupSource = 'dictionary' | 'translation service';

export function describeError(code: LookupErrorCode | undefined, source: LookupSource): string {
  switch (code) {
    case 'timeout':
      return `The ${source} took too long to respond.`;
    case 'rate-limited':
      return `Too many requests to the ${source}. Wait a minute, then retry.`;
    case 'network':
      return `Can't reach the ${source}. Check your connection.`;
    default:
      return `The ${source} isn't working right now.`;
  }
}

export function createLoadingRow(text: string): HTMLDivElement {
  const row = createElement('div', 'taplex-loading');
  row.append(createElement('div', 'taplex-spinner'), createElement('span', '', text));
  return row;
}

export function createNote(text: string): HTMLParagraphElement {
  return createElement('p', 'taplex-muted', text);
}

export function createErrorRow(
  message: string,
  actionLabel: string,
  onAction: () => void,
): HTMLDivElement {
  const row = createElement('div', 'taplex-error');
  row.setAttribute('role', 'alert');
  row.append(
    createElement('span', '', message),
    createButton('taplex-retry-btn', actionLabel, onAction),
  );
  return row;
}
