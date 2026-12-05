import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { h } from 'preact';
import { render, screen } from '@testing-library/preact';
import {
  checkForExtensionUpdates,
  fetchLatestGithubRelease,
  parseGithubRepo,
} from '../src/features/updater/githubReleaseApi';
import { UpdateBanner } from '../src/features/updater/UpdateBanner';
import {
  isNewerVersion,
  normalizeSemver,
} from '../src/features/updater/semverCompare';
import { DEFAULT_UPDATE_STATE } from '../src/shared/types/updater';

interface MockStorageArea {
  get: (key: string) => Promise<Record<string, unknown>>;
  set: (items: Record<string, unknown>) => Promise<void>;
}

interface ChromeMock {
  storage: {
    local: MockStorageArea;
  };
}

function createChromeMock(initial: Record<string, unknown> = {}): {
  store: Record<string, unknown>;
  chromeMock: ChromeMock;
} {
  const store = structuredClone(initial);
  const local: MockStorageArea = {
    get: async (key) =>
      Object.prototype.hasOwnProperty.call(store, key)
        ? { [key]: structuredClone(store[key]) }
        : {},
    set: async (items) => {
      Object.assign(store, structuredClone(items));
    },
  };

  return { store, chromeMock: { storage: { local } } };
}

function respond(payload: unknown, status = 200): typeof fetch {
  return async () => new Response(JSON.stringify(payload), { status });
}

describe('normalizeSemver', () => {
  it('parses plain and v-prefixed versions', () => {
    expect(normalizeSemver('v1.2.0')).toEqual([1, 2, 0]);
    expect(normalizeSemver('1.2.3')).toEqual([1, 2, 3]);
    expect(normalizeSemver('  v2.10.7  ')).toEqual([2, 10, 7]);
  });

  it('accepts pre-release and build metadata suffixes', () => {
    expect(normalizeSemver('v2.0.0-beta.1')).toEqual([2, 0, 0]);
    expect(normalizeSemver('1.2.3-rc.1+build.5')).toEqual([1, 2, 3]);
  });

  it('returns null for invalid version strings', () => {
    for (const value of [
      '',
      '1.2',
      'v1.2.x',
      '1.2.3.4',
      'release-1.2.3',
      'abc',
    ]) {
      expect(normalizeSemver(value)).toBeNull();
    }
  });
});

describe('isNewerVersion', () => {
  it('compares major, minor and patch numerically', () => {
    expect(isNewerVersion('v1.2.0', '1.1.9')).toBe(true);
    expect(isNewerVersion('v2.0.0', '1.9.9')).toBe(true);
    expect(isNewerVersion('1.10.0', '1.9.9')).toBe(true);
    expect(isNewerVersion('1.1.9', 'v1.2.0')).toBe(false);
  });

  it('returns false for equal versions', () => {
    expect(isNewerVersion('1.2.3', '1.2.3')).toBe(false);
    expect(isNewerVersion('v1.2.3', '1.2.3')).toBe(false);
    expect(isNewerVersion('1.2.3+build.5', '1.2.3')).toBe(false);
  });

  it('compares pre-release tags by their numeric version core', () => {
    expect(isNewerVersion('v2.0.0-rc.1', '1.9.9')).toBe(true);
    expect(isNewerVersion('1.2.4-beta.1', '1.2.3')).toBe(true);
    expect(isNewerVersion('1.2.3-beta.1', '1.2.3')).toBe(false);
  });

  it('returns false when either version is invalid', () => {
    expect(isNewerVersion('nope', '1.2.3')).toBe(false);
    expect(isNewerVersion('1.2.3', 'nope')).toBe(false);
    expect(isNewerVersion('', '')).toBe(false);
  });
});

describe('parseGithubRepo', () => {
  it('accepts owner/repo and full GitHub URLs', () => {
    expect(parseGithubRepo('example/plugin')).toEqual({
      owner: 'example',
      name: 'plugin',
    });
    expect(parseGithubRepo('https://github.com/example/plugin.git')).toEqual({
      owner: 'example',
      name: 'plugin',
    });
    expect(
      parseGithubRepo('https://github.com/example/plugin/releases'),
    ).toEqual({ owner: 'example', name: 'plugin' });
  });

  it('rejects malformed or non-GitHub inputs', () => {
    for (const value of [
      '',
      'owner',
      'owner/repo/extra',
      'bad repo',
      'https://gitlab.com/owner/repo',
      'https://github.com/owner',
    ]) {
      expect(parseGithubRepo(value)).toBeNull();
    }
  });
});

describe('fetchLatestGithubRelease', () => {
  it('returns a valid release payload', async () => {
    const releaseUrl =
      'https://github.com/example/plugin/releases/tag/v2.0.0';
    const zipAssetUrl =
      'https://github.com/example/plugin/releases/download/v2.0.0/plugin-dist.zip';
    const request = respond({
      tag_name: 'v2.0.0',
      html_url: releaseUrl,
      assets: [{ name: 'plugin-dist.zip', browser_download_url: zipAssetUrl }],
    });

    await expect(fetchLatestGithubRelease('example/plugin', request)).resolves.toEqual({
      tagName: 'v2.0.0',
      releaseUrl,
      zipAssetUrl,
    });
  });

  it('returns null for non-OK and malformed responses', async () => {
    await expect(
      fetchLatestGithubRelease('example/plugin', respond({}, 404)),
    ).resolves.toBeNull();
    await expect(
      fetchLatestGithubRelease('example/plugin', async () => new Response('not json')),
    ).resolves.toBeNull();
  });
});

describe('checkForExtensionUpdates', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('persists UpdateState and strips untrusted release URLs', async () => {
    const { store, chromeMock } = createChromeMock();
    vi.stubGlobal('chrome', chromeMock);
    const request = respond({
      tag_name: 'v2.0.0',
      html_url: 'http://github.com/example/plugin/releases',
      assets: [
        {
          name: 'plugin-dist.zip',
          browser_download_url: 'https://evil.example/plugin-dist.zip',
        },
      ],
    });

    const state = await checkForExtensionUpdates({
      currentVersion: '1.0.0',
      githubRepo: 'example/plugin',
      fetchImpl: request,
    });

    expect(state).toMatchObject({
      currentVersion: '1.0.0',
      latestVersion: 'v2.0.0',
      hasUpdate: true,
      releaseUrl: null,
      zipAssetUrl: null,
    });
    expect(state.checkedAt).toEqual(expect.any(Number));
    expect(store.updateState).toEqual(state);
  });
});

describe('UpdateBanner', () => {
  it('links only to trusted HTTPS GitHub release URLs', () => {
    const updateState = {
      ...DEFAULT_UPDATE_STATE,
      latestVersion: 'v2.0.0',
      hasUpdate: true,
    };
    const { rerender } = render(h(UpdateBanner, { updateState }));
    expect(screen.queryByRole('link')).toBeNull();

    const releaseUrl = 'https://github.com/example/plugin/releases/tag/v2.0.0';
    rerender(h(UpdateBanner, { updateState: { ...updateState, releaseUrl } }));
    expect(
      screen.getByRole('link', { name: 'Открыть релиз' }).getAttribute('href'),
    ).toBe(releaseUrl);

    for (const unsafeUrl of [
      'http://github.com/example/plugin',
      'javascript:alert(1)',
    ]) {
      rerender(
        h(UpdateBanner, { updateState: { ...updateState, releaseUrl: unsafeUrl } }),
      );
      expect(screen.queryByRole('link')).toBeNull();
    }
  });
});

describe('storageClient: default knife seeding', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('seeds 33 default knives when chrome.storage.local is empty', async () => {
    const { store, chromeMock } = createChromeMock();
    vi.stubGlobal('chrome', chromeMock);

    const { getStorage } = await import(
      '../src/shared/storage/storageClient'
    );
    const knives = await getStorage('knives');

    expect(knives).toHaveLength(33);
    expect(knives[0]?.name).toBe('HP-0055(2215)');
    expect(store.knives).toEqual(knives);
  });

  it('preserves an explicitly stored empty knife list instead of seeding', async () => {
    const { store, chromeMock } = createChromeMock({ knives: [] });
    vi.stubGlobal('chrome', chromeMock);

    const { getStorage } = await import(
      '../src/shared/storage/storageClient'
    );
    const knives = await getStorage('knives');

    expect(knives).toEqual([]);
    expect(store.knives).toEqual([]);
  });

  it('does not re-seed after the knife list is explicitly cleared', async () => {
    const { store, chromeMock } = createChromeMock();
    vi.stubGlobal('chrome', chromeMock);

    const { getStorage, setStorage } = await import(
      '../src/shared/storage/storageClient'
    );
    expect(await getStorage('knives')).toHaveLength(33);

    await setStorage('knives', []);

    expect(await getStorage('knives')).toEqual([]);
    expect(store.knives).toEqual([]);
  });

  it('rejects when chrome.storage.local.set rejects', async () => {
    const { chromeMock } = createChromeMock();
    chromeMock.storage.local.set = async () => {
      throw new Error('quota exceeded');
    };
    vi.stubGlobal('chrome', chromeMock);

    const { setStorage } = await import(
      '../src/shared/storage/storageClient'
    );

    await expect(setStorage('knives', [])).rejects.toThrow('quota exceeded');
  });
});
