export interface ApiConfig {
  readonly dictionaryApiUrl: string;
  /** Null when it isn't set. MyMemory then handles every translation. */
  readonly translateApiUrl: string | null;
  readonly myMemoryApiUrl: string;
}

function trimTrailingSlashes(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

/** `scripts/build.mjs` refuses to build unless the other two addresses are set. */
export const API_CONFIG: ApiConfig = {
  dictionaryApiUrl: trimTrailingSlashes(import.meta.env.VITE_DICTIONARY_API_URL),
  translateApiUrl: trimTrailingSlashes(import.meta.env.VITE_TRANSLATE_API_URL ?? '') || null,
  myMemoryApiUrl: trimTrailingSlashes(import.meta.env.VITE_MYMEMORY_API_URL),
};
