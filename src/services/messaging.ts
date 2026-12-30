import type { RuntimeMessage, RuntimeResponse } from '@/types';

const CONTEXT_INVALIDATED: RuntimeResponse<never> = {
  ok: false,
  code: 'context-invalidated',
  error: 'TapLex was updated. Refresh this page to keep using it.',
};

/**
 * Sends a message to the background worker. Never rejects: after an extension update,
 * `chrome.runtime` goes away in open tabs and sendMessage throws, which is reported as a code.
 */
export async function sendRuntimeMessage<T>(message: RuntimeMessage): Promise<RuntimeResponse<T>> {
  if (!chrome.runtime?.id) {
    return CONTEXT_INVALIDATED;
  }
  try {
    const response = (await chrome.runtime.sendMessage(message)) as RuntimeResponse<T> | undefined;
    return response ?? { ok: false, code: 'unavailable', error: 'TapLex did not respond.' };
  } catch (error: unknown) {
    if (!chrome.runtime?.id) {
      return CONTEXT_INVALIDATED;
    }
    return {
      ok: false,
      code: 'unavailable',
      error: error instanceof Error ? error.message : 'TapLex did not respond.',
    };
  }
}
