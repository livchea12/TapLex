import { build, loadEnv } from 'vite';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const rootDir = resolve(process.cwd());
const distDir = resolve(rootDir, 'dist');
const publicDir = resolve(rootDir, 'public');

const REQUIRED_API_URLS = ['VITE_DICTIONARY_API_URL', 'VITE_MYMEMORY_API_URL'];
const OPTIONAL_API_URLS = ['VITE_TRANSLATE_API_URL'];

function deriveHostPermissions(env) {
  const isSet = (key) => Boolean((env[key] ?? '').trim());
  const missing = REQUIRED_API_URLS.filter((key) => !isSet(key));
  if (missing.length > 0) {
    throw new Error(
      `Missing ${missing.join(', ')}. Copy .env.example to .env, or add them to your .env.`,
    );
  }

  const origins = [...REQUIRED_API_URLS, ...OPTIONAL_API_URLS.filter(isSet)].map((key) => {
    try {
      return `${new URL(env[key].trim()).origin}/*`;
    } catch {
      throw new Error(`Invalid URL in ${key}: "${env[key]}"`);
    }
  });
  return Array.from(new Set(origins));
}

async function runBuild() {
  const env = loadEnv('production', rootDir, 'VITE_');
  const hostPermissions = deriveHostPermissions(env);

  rmSync(distDir, { recursive: true, force: true });
  mkdirSync(distDir, { recursive: true });

  const entries = [
    {
      name: 'TapLexContent',
      entry: resolve(rootDir, 'src/content/index.ts'),
      fileName: 'content.js',
      formats: ['iife'], // Content scripts can't be ES modules.
    },
    {
      name: 'TapLexBackground',
      entry: resolve(rootDir, 'src/background/index.ts'),
      fileName: 'background.js',
      formats: ['es'],
    },
    {
      name: 'TapLexPopup',
      entry: resolve(rootDir, 'src/popup/index.ts'),
      fileName: 'popup.js',
      formats: ['es'],
    },
  ];

  for (const target of entries) {
    await build({
      configFile: false,
      root: rootDir,
      publicDir: false,
      resolve: {
        alias: {
          '@': resolve(rootDir, 'src'),
        },
      },
      build: {
        outDir: distDir,
        emptyOutDir: false,
        sourcemap: false,
        minify: 'esbuild',
        lib: {
          entry: target.entry,
          name: target.name,
          formats: target.formats,
          fileName: () => target.fileName,
        },
        rollupOptions: {
          output: {
            inlineDynamicImports: true,
          },
        },
      },
    });
  }

  cpSync(publicDir, distDir, { recursive: true });

  const manifestPath = resolve(distDir, 'manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  manifest.host_permissions = hostPermissions;
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

  cpSync(resolve(rootDir, 'src/popup/popup.html'), resolve(distDir, 'popup.html'));
  cpSync(resolve(rootDir, 'src/popup/popup.css'), resolve(distDir, 'popup.css'));
  cpSync(resolve(rootDir, 'src/styles/tokens.css'), resolve(distDir, 'tokens.css'));

  console.log('TapLex extension built successfully into dist/');
}

runBuild().catch((error) => {
  console.error('Build failed:', error instanceof Error ? error.message : error);
  process.exit(1);
});
