import type { KnifeRecord } from '../../shared/types/knife';

export function pushRecentKnife(
  recentIds: readonly string[],
  knifeId: string,
  limit = 5,
): string[] {
  const maxItems = Math.min(Math.max(0, Math.floor(limit)), 5);
  if (maxItems === 0 || knifeId.trim() === '') {
    return recentIds.slice(0, maxItems);
  }

  const deduplicated = recentIds.filter((id) => id !== knifeId);
  return [knifeId, ...deduplicated].slice(0, maxItems);
}

export function resolveRecentKnives(
  recentIds: readonly string[],
  knives: readonly KnifeRecord[],
): KnifeRecord[] {
  const byId = new Map(knives.map((knife) => [knife.id, knife]));
  const resolved: KnifeRecord[] = [];

  for (const id of recentIds) {
    const knife = byId.get(id);
    if (knife) {
      resolved.push(knife);
    }
  }

  return resolved;
}
