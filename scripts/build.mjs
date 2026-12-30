import { build, loadEnv } from 'vite';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const rootDir = resolve(process.cwd());
const distDir = resolve(rootDir, 'dist');
const publicDir = resolve(rootDir, 'public');

function deriveHostPermissions(env) {
  const urlKeys = [
    'VITE_DICTIONARY_API_URL',
    'VITE_TRANSLATE_API_URL',
    'VITE_MYMEMORY_API_URL',
  ];

  const origins = new Set();
  for (const key of urlKeys) {
    const raw = (env[key] ?? '').trim();
    if (!raw) {
      continue;
    }
    try {
      const parsed = new URL(raw);
      origins.add(`${parsed.origin}/*`);
    } catch {
      throw new Error(`Invalid URL in ${key}: "${raw}"`);
    }
  }

  return Array.from(origins);
}

/**
 * Bundles each Chrome Manifest V3 entry point with its required output format:
 * - content.js: self-contained IIFE (safe on strict CSP news sites)
 * - background.js: single-file ES module service worker
 * - popup.js: single-file ES module for toolbar popup
 */
async function runBuild() {
  const env = loadEnv('production', rootDir, 'VITE_');
  const hostPermissions = deriveHostPermissions(env);

  if (hostPermissions.length === 0) {
    console.warn(
      'Warning: No VITE_*_API_URL endpoints found in .env. Copy .env.example to .env and configure your endpoints.',
    );
  }

  rmSync(distDir, { recursive: true, force: true });
  mkdirSync(distDir, { recursive: true });

  const entries = [
    {
      name: 'TapLexContent',
      entry: resolve(rootDir, 'src/content/index.ts'),
      fileName: 'content.js',
      formats: ['iife'],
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
  console.error('Build failed:', error);
  process.exit(1);
});
