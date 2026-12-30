import { build } from 'vite';
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

const rootDir = resolve(process.cwd());
const distDir = resolve(rootDir, 'dist');
const publicDir = resolve(rootDir, 'public');

/**
 * Bundles each Chrome Manifest V3 entry point with its required output format:
 * - content.js: self-contained IIFE (safe on strict CSP news sites)
 * - background.js: single-file ES module service worker
 * - popup.js: single-file ES module for toolbar popup
 */
async function runBuild() {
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
  cpSync(resolve(rootDir, 'src/popup/popup.html'), resolve(distDir, 'popup.html'));
  cpSync(resolve(rootDir, 'src/popup/popup.css'), resolve(distDir, 'popup.css'));

  console.log('TapLex extension built successfully into dist/');
}

runBuild().catch((error) => {
  console.error('Build failed:', error);
  process.exit(1);
});
