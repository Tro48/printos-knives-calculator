import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { build } from 'vite';
import preact from '@preact/preset-vite';

const rootDir = resolve(import.meta.dirname, '..');
const distDir = resolve(rootDir, 'dist');

async function buildExtension() {
  // 1. Build popup, options, and background service worker
  await build({
    configFile: resolve(rootDir, 'vite.config.ts'),
  });

  // 2. Build content script as a standalone IIFE bundle (no dynamic ESM imports in MV3 content scripts)
  await build({
    configFile: false,
    root: rootDir,
    publicDir: false,
    plugins: [preact()],
    build: {
      outDir: distDir,
      emptyOutDir: false,
      sourcemap: false,
      lib: {
        entry: resolve(rootDir, 'src/entries/content/main.tsx'),
        name: 'PrintOsHelperContent',
        formats: ['iife'],
        fileName: () => 'content.js',
      },
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
          extend: true,
        },
      },
    },
    define: {
      'process.env.NODE_ENV': JSON.stringify('production'),
    },
  });

  // 3. Emit dist/manifest.json (injecting release update_url / key when CI env vars are provided)
  mkdirSync(distDir, { recursive: true });
  const manifestPath = resolve(rootDir, 'manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

  const pkg = JSON.parse(readFileSync(resolve(rootDir, 'package.json'), 'utf8'));
  manifest.version = pkg.version;

  const repo = process.env.GITHUB_REPOSITORY?.trim();
  if (repo) {
    manifest.update_url = `https://github.com/${repo}/releases/latest/download/updates.xml`;
  }
  const publicKey = process.env.CRX_PUBLIC_KEY?.trim();
  if (publicKey) {
    manifest.key = publicKey;
  }

  writeFileSync(resolve(distDir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');

  // Keep a direct copy of root README/license if needed later; icons are already copied via publicDir
  copyFileSync(resolve(rootDir, 'public/icons/icon-128.png'), resolve(distDir, 'icons/icon-128.png'));
}

buildExtension().catch((error) => {
  console.error('Extension build failed:', error);
  process.exit(1);
});
