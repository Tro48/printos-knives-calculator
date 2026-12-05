#!/usr/bin/env node
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = resolve(import.meta.dirname, '..');
const packageJson = JSON.parse(
  readFileSync(resolve(rootDir, 'package.json'), 'utf8'),
);

const REPO_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

function escapeXml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function readArgument(name) {
  const inline = process.argv.find((argument) => argument.startsWith(`${name}=`));
  if (inline) return inline.slice(name.length + 1);

  const index = process.argv.indexOf(name);
  if (index === -1) return undefined;
  const value = process.argv[index + 1];
  if (!value || value.startsWith('--')) {
    throw new Error(`Аргумент ${name} требует значение.`);
  }
  return value;
}

export function buildUpdatesXml({ appId, repo, version }) {
  if (!appId) throw new Error('Не задан appid расширения.');
  if (!REPO_PATTERN.test(repo)) {
    throw new Error(
      'Репозиторий должен быть в формате owner/repo (например, user/printos-plugin).',
    );
  }

  const codebase =
    `https://github.com/${repo}/releases/latest/download/plugin.crx`;
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gupdate xmlns="http://www.google.com/update2/response" protocol="2.0">',
    `  <app appid="${escapeXml(appId)}">`,
    `    <updatecheck codebase="${escapeXml(codebase)}" version="${escapeXml(version)}" />`,
    '  </app>',
    '</gupdate>',
    '',
  ].join('\n');
}

function main() {
  const repo = (
    readArgument('--repo') ??
    process.env.GITHUB_REPOSITORY ??
    ''
  ).trim();
  const appId = (
    readArgument('--appid') ??
    process.env.CRX_EXTENSION_ID ??
    ''
  ).trim();
  const outputArg = readArgument('--output') ?? 'dist/updates.xml';
  const outputPath = resolve(rootDir, outputArg);

  if (!repo) {
    throw new Error(
      'Укажите репозиторий через --repo или GITHUB_REPOSITORY (owner/repo).',
    );
  }
  if (!appId) {
    throw new Error('Укажите appid через --appid или CRX_EXTENSION_ID.');
  }

  const version = String(packageJson.version ?? '0.0.0');
  const xml = buildUpdatesXml({ appId, repo, version });
  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, xml, 'utf8');
  process.stdout.write(`Обновление записано: ${outputPath}\n`);
}

const invokedDirectly =
  process.argv[1] !== undefined &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly) {
  try {
    main();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Не удалось создать updates.xml: ${message}`);
    process.exit(1);
  }
}
