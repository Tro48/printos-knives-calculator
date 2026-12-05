import { getStorage, setStorage } from '../../shared/storage/storageClient';
import type { UpdateState } from '../../shared/types/updater';
import { DEFAULT_UPDATE_STATE } from '../../shared/types/updater';
import { isNewerVersion } from './semverCompare';

export interface GithubReleaseInfo {
  tagName: string;
  releaseUrl: string | null;
  zipAssetUrl: string | null;
}

export interface CheckForExtensionUpdatesOptions {
  currentVersion?: string;
  githubRepo?: string;
  fetchImpl?: typeof fetch;
}

const GITHUB_API_ORIGIN = 'https://api.github.com';
const ZIP_ASSET_NAME = 'plugin-dist.zip';
const OWNER_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;
const REPO_PATTERN = /^[A-Za-z0-9._-]{1,100}$/;
const TRUSTED_GITHUB_HOSTS = new Set([
  'github.com',
  'www.github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
  'codeload.github.com',
]);

export function sanitizeGithubHttpsUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return null;
    if (!TRUSTED_GITHUB_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null
    ? (value as Record<string, unknown>)
    : null;
}

function extractFromGithubUrl(value: string): string | null {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (host !== 'github.com' && host !== 'www.github.com') return null;

    const [owner, rawName] = url.pathname.split('/').filter(Boolean);
    if (!owner || !rawName) return null;
    return `${owner}/${rawName.replace(/\.git$/i, '')}`;
  } catch {
    return null;
  }
}

export function parseGithubRepo(repo: string): { owner: string; name: string } | null {
  const trimmed = repo.trim();
  if (!trimmed) return null;

  const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)
    ? extractFromGithubUrl(trimmed)
    : trimmed;
  if (!candidate) return null;

  const separator = candidate.indexOf('/');
  if (separator <= 0 || separator !== candidate.lastIndexOf('/')) return null;

  const owner = candidate.slice(0, separator);
  const name = candidate.slice(separator + 1).replace(/\.git$/i, '');
  if (!OWNER_PATTERN.test(owner) || !REPO_PATTERN.test(name)) return null;
  if (name === '.' || name === '..') return null;

  return { owner, name };
}

function findZipAssetUrl(assets: unknown): string | null {
  if (!Array.isArray(assets)) return null;

  for (const asset of assets) {
    const record = asRecord(asset);
    if (!record || record.name !== ZIP_ASSET_NAME) continue;

    const downloadUrl = sanitizeGithubHttpsUrl(record.browser_download_url);
    if (downloadUrl) return downloadUrl;
  }
  return null;
}

function parseReleasePayload(payload: unknown): GithubReleaseInfo | null {
  const record = asRecord(payload);
  if (!record) return null;

  const tagName = record.tag_name;
  if (typeof tagName !== 'string' || !tagName.trim()) return null;

  return {
    tagName: tagName.trim(),
    releaseUrl: sanitizeGithubHttpsUrl(record.html_url),
    zipAssetUrl: findZipAssetUrl(record.assets),
  };
}

export async function fetchLatestGithubRelease(
  repo: string,
  fetchImpl?: typeof fetch,
): Promise<GithubReleaseInfo | null> {
  const parsed = parseGithubRepo(repo);
  if (!parsed) return null;

  const request = fetchImpl ?? globalThis.fetch;
  if (typeof request !== 'function') return null;

  const url = `${GITHUB_API_ORIGIN}/repos/${parsed.owner}/${parsed.name}/releases/latest`;
  try {
    const response = await request(url, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (!response.ok) return null;
    const payload: unknown = await response.json();
    return parseReleasePayload(payload);
  } catch {
    return null;
  }
}

function readCurrentVersion(): string {
  try {
    const version = chrome.runtime.getManifest().version;
    return typeof version === 'string' && version
      ? version
      : DEFAULT_UPDATE_STATE.currentVersion;
  } catch {
    return DEFAULT_UPDATE_STATE.currentVersion;
  }
}

async function resolveGithubRepo(explicitRepo?: string): Promise<string> {
  if (explicitRepo !== undefined) return explicitRepo.trim();
  const settings = await getStorage('settings');
  return settings.githubRepo;
}

export async function checkForExtensionUpdates(
  options: CheckForExtensionUpdatesOptions = {},
): Promise<UpdateState> {
  const currentVersion = options.currentVersion?.trim() || readCurrentVersion();
  const githubRepo = await resolveGithubRepo(options.githubRepo);
  const release = githubRepo
    ? await fetchLatestGithubRelease(githubRepo, options.fetchImpl)
    : null;

  const nextState: UpdateState = {
    currentVersion,
    latestVersion: release?.tagName ?? null,
    hasUpdate: release ? isNewerVersion(release.tagName, currentVersion) : false,
    releaseUrl: release?.releaseUrl ?? null,
    zipAssetUrl: release?.zipAssetUrl ?? null,
    checkedAt: Date.now(),
  };

  await setStorage('updateState', nextState);
  return nextState;
}
