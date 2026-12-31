import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import { sendRuntimeMessage } from '@/services/messaging';
import {
  DEFAULT_SETTINGS,
  type ExtensionSettings,
  type RuntimeResponse,
  type SavedWord,
} from '@/types';
import { installFakeBackground } from './helpers/fakeBackground';

afterEach(() => vi.unstubAllGlobals());

describe('sendRuntimeMessage', () => {
  it('returns the reply, typed by the message', async () => {
    installFakeBackground();

    const settings = await sendRuntimeMessage({ type: 'GET_SETTINGS' });
    expect(settings).toEqual({ ok: true, data: DEFAULT_SETTINGS });
    // Checked by `pnpm typecheck`, not when the test runs.
    expectTypeOf(settings).toEqualTypeOf<RuntimeResponse<ExtensionSettings>>();

    const words = await sendRuntimeMessage({ type: 'GET_SAVED_WORDS' });
    expectTypeOf(words).toEqualTypeOf<RuntimeResponse<SavedWord[]>>();
  });

  it('reports a missing reply and a failed send', async () => {
    const { sendMessage } = installFakeBackground();
    sendMessage.mockResolvedValueOnce(undefined);
    expect(await sendRuntimeMessage({ type: 'GET_SETTINGS' })).toMatchObject({
      ok: false,
      code: 'unavailable',
    });
    sendMessage.mockRejectedValueOnce(new Error('no receiver'));
    expect(await sendRuntimeMessage({ type: 'GET_SETTINGS' })).toMatchObject({
      ok: false,
      error: 'no receiver',
    });
  });

  it('reports when the extension was updated', async () => {
    vi.stubGlobal('chrome', { runtime: {} });
    expect(await sendRuntimeMessage({ type: 'GET_SETTINGS' })).toMatchObject({
      code: 'context-invalidated',
    });
  });
});
