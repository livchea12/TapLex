import { createSvgIcon, type IconKind } from '@/content/card/icons';
import { createButton } from '@/ui/dom';

const COPIED_FEEDBACK_MS = 1200;

export function createIconButton(
  icon: IconKind,
  label: string,
  onClick: () => void,
): HTMLButtonElement {
  const button = createButton('taplex-icon-btn', '', onClick);
  button.title = label;
  button.setAttribute('aria-label', label);
  button.append(createSvgIcon(icon));
  return button;
}

export function createCopyButton(getText: () => string | undefined): HTMLButtonElement {
  const button = createIconButton('copy', 'Copy translation', (): void => void copy());

  const copy = async (): Promise<void> => {
    const text = getText();
    if (!text) {
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      button.title = "Couldn't copy";
      return;
    }
    button.classList.add('copied');
    button.replaceChildren(createSvgIcon('check'));
    button.title = 'Copied!';
    setTimeout((): void => {
      button.classList.remove('copied');
      button.replaceChildren(createSvgIcon('copy'));
      button.title = 'Copy translation';
    }, COPIED_FEEDBACK_MS);
  };

  return button;
}

/** `onToggle` returns whether the word is saved afterwards. The header is highlighted when it is. */
export function createSaveButton(
  header: HTMLElement,
  initiallySaved: boolean,
  onToggle: () => Promise<boolean>,
): HTMLButtonElement {
  const button = createIconButton('star', 'Save', (): void => void onToggle().then(showSaved));

  const showSaved = (saved: boolean): void => {
    header.classList.toggle('saved', saved);
    button.classList.toggle('saved', saved);
    button.title = saved ? 'Remove from saved words' : 'Save';
    button.setAttribute('aria-label', button.title);
  };
  showSaved(initiallySaved);

  return button;
}
