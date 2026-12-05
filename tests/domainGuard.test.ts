import { describe, expect, it } from 'vitest';
import {
  isHostAllowed,
  normalizeHostEntry,
} from '../src/printos/domainGuard';

describe('normalizeHostEntry', () => {
  it('strips http and https schemes, lowercase and path/query/fragment', () => {
    expect(normalizeHostEntry('HTTP://Example.COM/path/to?x=1#frag')).toBe(
      'example.com',
    );
    expect(normalizeHostEntry('https://PrintOS.local/')).toBe('printos.local');
    expect(normalizeHostEntry('  PrintOS.Local  ')).toBe('printos.local');
  });

  it('strips protocol-relative prefixes, paths and trailing slashes', () => {
    expect(normalizeHostEntry('//192.168.1.50:8080/')).toBe(
      '192.168.1.50:8080',
    );
    expect(normalizeHostEntry('example.com///')).toBe('example.com');
    expect(normalizeHostEntry('https://printos.local/app/?q=1')).toBe(
      'printos.local',
    );
  });

  it('keeps ports and returns an empty string for blank input', () => {
    expect(normalizeHostEntry('192.168.1.50:8080/')).toBe(
      '192.168.1.50:8080',
    );
    expect(normalizeHostEntry('   ')).toBe('');
    expect(normalizeHostEntry('')).toBe('');
  });
});

describe('isHostAllowed: port matching', () => {
  it('matches an identical host and port', () => {
    expect(
      isHostAllowed('192.168.1.50:8080', '192.168.1.50', [
        '192.168.1.50:8080',
      ]),
    ).toBe(true);
  });

  it('does not match a portless location against a port-specific entry', () => {
    expect(
      isHostAllowed('192.168.1.50', '192.168.1.50', ['192.168.1.50:8080']),
    ).toBe(false);
  });

  it('matches any port when the allowed entry is portless', () => {
    expect(
      isHostAllowed('192.168.1.50:8080', '192.168.1.50', ['192.168.1.50']),
    ).toBe(true);
    expect(
      isHostAllowed('192.168.1.50:9090', '192.168.1.50', ['192.168.1.50']),
    ).toBe(true);
  });

  it('rejects a different port on a port-specific entry', () => {
    expect(
      isHostAllowed('192.168.1.50:9090', '192.168.1.50', [
        '192.168.1.50:8080',
      ]),
    ).toBe(false);
  });
});

describe('isHostAllowed: wildcard entries', () => {
  it('matches subdomains of *.printos.local', () => {
    expect(
      isHostAllowed('a.printos.local', 'a.printos.local', ['*.printos.local']),
    ).toBe(true);
    expect(
      isHostAllowed('deep.a.printos.local', 'deep.a.printos.local', [
        '*.printos.local',
      ]),
    ).toBe(true);
  });

  it('does not match the bare domain or a suffix-only lookalike', () => {
    expect(
      isHostAllowed('printos.local', 'printos.local', ['*.printos.local']),
    ).toBe(false);
    expect(
      isHostAllowed('evilprintos.local', 'evilprintos.local', [
        '*.printos.local',
      ]),
    ).toBe(false);
  });

  it('normalizes uppercase wildcard entries', () => {
    expect(
      isHostAllowed('A.PrintOS.local', 'A.PrintOS.local', [
        'HTTPS://*.PRINTOS.LOCAL/',
      ]),
    ).toBe(true);
  });
});

describe('isHostAllowed: wildcard with an explicit port', () => {
  it('matches the subdomain only on the allowed port', () => {
    expect(
      isHostAllowed('app.printos.local:8080', 'app.printos.local', [
        '*.printos.local:8080',
      ]),
    ).toBe(true);
    expect(
      isHostAllowed('app.printos.local:9090', 'app.printos.local', [
        '*.printos.local:8080',
      ]),
    ).toBe(false);
  });

  it('does not match the bare domain on the allowed port', () => {
    expect(
      isHostAllowed('printos.local:8080', 'printos.local', [
        '*.printos.local:8080',
      ]),
    ).toBe(false);
  });
});

describe('isHostAllowed: general rules', () => {
  it('returns false for an empty allowed list', () => {
    expect(isHostAllowed('printos.local', 'printos.local', [])).toBe(false);
    expect(isHostAllowed('192.168.1.50', '192.168.1.50', [])).toBe(false);
  });

  it('normalizes the allowed entry and ignores a trailing dot in the hostname', () => {
    expect(
      isHostAllowed('printos.local', 'printos.local', [
        'HTTPS://PrintOS.local/app',
      ]),
    ).toBe(true);
    expect(
      isHostAllowed('printos.local.', 'printos.local.', ['printos.local']),
    ).toBe(true);
  });

  it('returns false when the location hostname is empty', () => {
    expect(isHostAllowed('', '', ['printos.local'])).toBe(false);
    expect(isHostAllowed('printos.local', '', ['printos.local'])).toBe(false);
  });
});
