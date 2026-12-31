import { vi, type Mock } from 'vitest';
import {
  DEFAULT_SETTINGS,
  type RuntimeMessage,
  type RuntimeMessageType,
  type RuntimeResponse,
  type RuntimeResponseData,
} from '@/types';

export type Replies = {
  [T in RuntimeMessageType]?: RuntimeResponse<RuntimeResponseData[T]>;
};

type StorageListener = (
  changes: Record<string, { newValue?: unknown }>,
  areaName: string,
) => void;

export interface FakeBackground {
  /** Change an entry to change what later messages get back. */
  replies: Replies;
  sendMessage: Mock<(message: RuntimeMessage) => Promise<RuntimeResponse | undefined>>;
  changeStorage: (area: 'sync' | 'local', key: string, newValue: unknown) => void;
}

export const FAILURE: RuntimeResponse<never> = { ok: false, error: 'broken', code: 'unavailable' };

export function installFakeBackground(
  overrides: Replies = {},
  chromeExtras: Record<string, unknown> = {},
): FakeBackground {
  const replies: Replies = {
    GET_SETTINGS: { ok: true, data: DEFAULT_SETTINGS },
    GET_SAVED_WORDS: { ok: true, data: [] },
    GET_ALLOWED_SITES: { ok: true, data: [] },
    ...overrides,
  };
  const listeners: StorageListener[] = [];
  const sendMessage = vi.fn(async (message: RuntimeMessage) => replies[message.type]);

  vi.stubGlobal('chrome', {
    runtime: { id: 'taplex', sendMessage },
    storage: {
      onChanged: { addListener: (listener: StorageListener) => void listeners.push(listener) },
    },
    ...chromeExtras,
  });

  return {
    replies,
    sendMessage,
    changeStorage: (area, key, newValue) =>
      listeners.forEach((listener) => listener({ [key]: { newValue } }, area)),
  };
}
