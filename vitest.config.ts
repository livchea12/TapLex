import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    // Requests are stubbed. The services only need the addresses to be set.
    env: {
      VITE_DICTIONARY_API_URL: 'https://dictionary.test/en',
      VITE_TRANSLATE_API_URL: 'https://translate.test/single',
      VITE_MYMEMORY_API_URL: 'https://fallback.test/get',
    },
  },
});
