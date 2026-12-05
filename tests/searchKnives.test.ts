import { describe, expect, it } from 'vitest';
import {
  extractNumericTokens,
  sanitizeDigitQuery,
  searchKnives,
} from '../src/features/knives/searchKnives';
import {
  pushRecentKnife,
  resolveRecentKnives,
} from '../src/features/knives/recentKnives';
import type { KnifeRecord } from '../src/shared/types/knife';

function knife(id: string, name: string): KnifeRecord {
  return { id, name, streams: '1' };
}

const sampleCatalog: readonly KnifeRecord[] = [
  knife('k1', 'HP-0055(2215)'),
  knife('k2', 'HP-0059(2170)'),
  knife('k3', 'HP(1146) DM'),
];

describe('searchKnives: query and token normalization', () => {
  it('strips letters, spaces, dashes, slashes and parentheses', () => {
    expect(sanitizeDigitQuery('HP-0055 (2215)')).toBe('00552215');
    expect(sanitizeDigitQuery('  HP 116(108)-14 DM ')).toBe('11610814');
    expect(sanitizeDigitQuery('Нож № 1282/комплект')).toBe('1282');
    expect(sanitizeDigitQuery('no digits here')).toBe('');
  });

  it('extracts raw and leading-zero-normalized tokens', () => {
    const hp0055 = extractNumericTokens('HP-0055(2215)');
    expect(hp0055.raw).toEqual(['0055', '2215']);
    expect(hp0055.normalized).toEqual(['55', '2215']);

    const hp116 = extractNumericTokens('HP 116(108)-14 DM');
    expect(hp116.raw).toEqual(['116', '108', '14']);
    expect(hp116.normalized).toEqual(['116', '108', '14']);

    const leadingZeros = extractNumericTokens('0027(2299)');
    expect(leadingZeros.raw).toEqual(['0027', '2299']);
    expect(leadingZeros.normalized).toEqual(['27', '2299']);

    expect(extractNumericTokens('HP DM')).toEqual({ raw: [], normalized: [] });
  });
});

describe('searchKnives: exact matching', () => {
  it('matches a query with no leading zeros against a zero-padded token', () => {
    const [match] = searchKnives(sampleCatalog, '55');

    expect(match?.knife.name).toBe('HP-0055(2215)');
    expect(match?.matchType).toBe('exact');
    expect(match?.matchedToken).toBe('0055');
  });

  it('matches the same knife when the query includes leading zeros', () => {
    const [noZeros] = searchKnives(sampleCatalog, '55');
    const [withZeros] = searchKnives(sampleCatalog, '0055');

    expect(withZeros?.knife.name).toBe('HP-0055(2215)');
    expect(withZeros?.matchType).toBe('exact');
    expect(withZeros?.knife.id).toBe(noZeros?.knife.id);
  });

  it('matches other exact tokens in the same name', () => {
    const [secondToken] = searchKnives(sampleCatalog, '2215');
    const [parenToken] = searchKnives(sampleCatalog, '1146');

    expect(secondToken?.knife.name).toBe('HP-0055(2215)');
    expect(parenToken?.knife.name).toBe('HP(1146) DM');
  });
});

describe('searchKnives: ranking priority', () => {
  it('orders exact before prefix before substring', () => {
    const matches = searchKnives(
      [knife('a', '1055'), knife('b', '550'), knife('c', '55')],
      '55',
    );

    expect(matches.map((match) => match.matchType)).toEqual([
      'exact',
      'prefix',
      'substring',
    ]);
    expect(matches.map((match) => match.knife.name)).toEqual([
      '55',
      '550',
      '1055',
    ]);
  });

  it('puts 1282 and 1282(комплект) ahead of substring matches', () => {
    const matches = searchKnives(
      [
        knife('substring-1', '551282'),
        knife('exact-b', '1282(комплект)'),
        knife('substring-2', 'HP-91282'),
        knife('exact-a', '1282'),
      ],
      '1282',
    );

    expect(matches.map((match) => match.tier)).toEqual([0, 0, 2, 2]);
    const exactNames = matches
      .slice(0, 2)
      .map((match) => match.knife.name)
      .sort();
    expect(exactNames).toEqual(['1282', '1282(комплект)']);
    expect(matches.slice(2).every((match) => match.matchType === 'substring')).toBe(
      true,
    );
  });

  it('returns an empty array for empty or non-digit queries', () => {
    for (const query of ['', '   ', 'abc', 'HP DM', '-()', 'Нож']) {
      expect(searchKnives(sampleCatalog, query)).toEqual([]);
    }
    expect(searchKnives([], '55')).toEqual([]);
  });
});

describe('recentKnives: MRU behavior', () => {
  it('adds new ids to the front', () => {
    expect(pushRecentKnife(['a', 'b', 'c'], 'd')).toEqual(['d', 'a', 'b', 'c']);
  });

  it('promotes an existing id without duplicating it', () => {
    const promoted = pushRecentKnife(['a', 'b', 'c'], 'b');

    expect(promoted).toEqual(['b', 'a', 'c']);
    expect(promoted.filter((id) => id === 'b')).toHaveLength(1);
  });

  it('evicts the least recently used id beyond five entries', () => {
    const state = ['e', 'd', 'c', 'b', 'a'];
    const next = pushRecentKnife(state, 'f');

    expect(next).toEqual(['f', 'e', 'd', 'c', 'b']);
    expect(next).toHaveLength(5);
  });

  it('ignores blank ids and clamps the limit to five', () => {
    expect(pushRecentKnife(['a', 'b'], '   ')).toEqual(['a', 'b']);
    expect(pushRecentKnife(['a', 'b', 'c'], 'd', 2)).toEqual(['d', 'a']);
    expect(pushRecentKnife(['a'], 'b', 10)).toEqual(['b', 'a']);
  });
});

describe('recentKnives: resolving against the knife database', () => {
  it('filters deleted ids while preserving recent order', () => {
    const knives = [knife('a', 'Alpha'), knife('c', 'Charlie')];
    const resolved = resolveRecentKnives(['c', 'deleted', 'a'], knives);

    expect(resolved.map((item) => item.id)).toEqual(['c', 'a']);
  });

  it('returns an empty list when every recent id was deleted', () => {
    const knives = [knife('a', 'Alpha')];

    expect(resolveRecentKnives(['deleted', 'missing'], knives)).toEqual([]);
    expect(resolveRecentKnives([], knives)).toEqual([]);
  });
});
