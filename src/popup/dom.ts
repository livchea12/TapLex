import { createButton, createElement } from '@/ui/dom';

export function getRequiredElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`Missing required popup element: #${id}`);
  }
  return element as T;
}

export function createLoadError(message: string, onRetry: () => void): HTMLDivElement {
  const box = createElement('div', 'load-error');
  box.setAttribute('role', 'alert');
  box.append(createElement('span', '', message), createButton('edit-btn', 'Retry', onRetry));
  return box;
}
