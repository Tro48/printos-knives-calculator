import type { KnifeRecord } from '../../shared/types/knife';

export type KnifeMatchType = 'exact' | 'prefix' | 'substring';
export type KnifeMatchTier = 0 | 1 | 2;

export interface KnifeSearchMatch {
  knife: KnifeRecord;
  matchType: KnifeMatchType;
  tier: KnifeMatchTier;
  matchedToken: string;
}

const TIER_NAMES: Record<KnifeMatchTier, KnifeMatchType> = {
  0: 'exact',
  1: 'prefix',
  2: 'substring',
};

export function sanitizeDigitQuery(raw: string): string {
  return raw.replace(/\D+/g, '');
}

function normalizeNumericToken(token: string): string {
  const stripped = token.replace(/^0+/, '');
  return stripped === '' ? '0' : stripped;
}

export function extractNumericTokens(name: string): {
  raw: string[];
  normalized: string[];
} {
  const raw = name.match(/\d+/g) ?? [];
  return {
    raw,
    normalized: raw.map(normalizeNumericToken),
  };
}

function uniqueValues(values: readonly string[]): string[] {
  return [...new Set(values.filter((value) => value.length > 0))];
}

function getTier(token: string, query: string): KnifeMatchTier | null {
  if (token === query) {
    return 0;
  }
  if (token.startsWith(query)) {
    return 1;
  }
  if (token.includes(query)) {
    return 2;
  }
  return null;
}

interface BestMatch {
  tier: KnifeMatchTier;
  token: string;
}

function findBestMatch(
  tokens: readonly string[],
  normalizedTokens: readonly string[],
  queryVariants: readonly string[],
): BestMatch | null {
  let best: BestMatch | null = null;

  for (let index = 0; index < tokens.length; index += 1) {
    const rawToken = tokens[index];
    if (!rawToken) {
      continue;
    }
    const normalizedToken = normalizedTokens[index] ?? rawToken;

    for (const query of queryVariants) {
      for (const token of [rawToken, normalizedToken]) {
        const tier = getTier(token, query);
        if (tier !== null && (best === null || tier < best.tier)) {
          best = { tier, token: rawToken };
        }
      }
    }
  }

  return best;
}

export function searchKnives(
  knives: readonly KnifeRecord[],
  rawQuery: string,
): KnifeSearchMatch[] {
  const query = sanitizeDigitQuery(rawQuery);
  if (query === '') {
    return [];
  }

  const queryVariants = uniqueValues([query, normalizeNumericToken(query)]);
  const matches: KnifeSearchMatch[] = [];

  for (const knife of knives) {
    const { raw, normalized } = extractNumericTokens(knife.name);
    const best = findBestMatch(raw, normalized, queryVariants);
    if (best !== null) {
      matches.push({
        knife,
        matchType: TIER_NAMES[best.tier],
        tier: best.tier,
        matchedToken: best.token,
      });
    }
  }

  matches.sort((left, right) => {
    if (left.tier !== right.tier) {
      return left.tier - right.tier;
    }
    return (
      left.knife.name.localeCompare(right.knife.name, 'ru') ||
      left.knife.id.localeCompare(right.knife.id, 'ru')
    );
  });

  return matches;
}
