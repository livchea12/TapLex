import { getRequiredElement } from '@/popup/dom';

export function showNotice(message: string): void {
  const notice = getRequiredElement('popup-notice');
  notice.textContent = message;
  notice.classList.remove('hidden');
}

export function clearNotice(): void {
  const notice = getRequiredElement('popup-notice');
  notice.textContent = '';
  notice.classList.add('hidden');
}
