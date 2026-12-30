import type { LookupErrorCode } from '@/types';

const REQUEST_TIMEOUT_MS = 3000;

export class LookupError extends Error {
  public readonly code: LookupErrorCode;

  public constructor(code: LookupErrorCode, message: string) {
    super(message);
    this.name = 'LookupError';
    this.code = code;
  }
}

export function httpError(service: string, status: number): LookupError {
  return new LookupError(
    status === 429 ? 'rate-limited' : 'unavailable',
    `${service} request failed with status ${status}`,
  );
}

/** The timeout also covers reading the response body, not just receiving the headers. */
export function fetchWithTimeout(url: string): Promise<Response> {
  return fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
}

export function toErrorCode(error: unknown): LookupErrorCode {
  if (error instanceof LookupError) {
    return error.code;
  }
  if (error instanceof DOMException && error.name === 'TimeoutError') {
    return 'timeout';
  }
  // fetch() rejects with a TypeError when the server can't be reached.
  if (error instanceof TypeError) {
    return 'network';
  }
  return 'unavailable';
}
