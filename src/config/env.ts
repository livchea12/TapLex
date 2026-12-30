export interface ApiConfig {
  readonly dictionaryApiUrl: string;
  readonly translateApiUrl: string;
  readonly myMemoryApiUrl: string;
}

function cleanBaseUrl(value: string | undefined): string {
  return (value ?? '').trim().replace(/\/+$/, '');
}

export const API_CONFIG: ApiConfig = {
  dictionaryApiUrl: cleanBaseUrl(import.meta.env.VITE_DICTIONARY_API_URL),
  translateApiUrl: cleanBaseUrl(import.meta.env.VITE_TRANSLATE_API_URL),
  myMemoryApiUrl: cleanBaseUrl(import.meta.env.VITE_MYMEMORY_API_URL),
};
