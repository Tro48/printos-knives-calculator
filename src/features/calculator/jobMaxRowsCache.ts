import { getStorage, setStorage, type JobMaxRowsEntry } from '../../shared/storage/storageClient';

const MAX_CACHED_JOBS = 100;

export function findJobMaxRows(
  entries: readonly JobMaxRowsEntry[],
  jobName: string | null | undefined,
): number | undefined {
  if (!jobName) return undefined;
  return entries.find((entry) => entry.jobName === jobName)?.maxRows;
}

export function upsertJobMaxRows(
  entries: readonly JobMaxRowsEntry[],
  jobName: string,
  maxRows: number,
  limit = MAX_CACHED_JOBS,
): JobMaxRowsEntry[] {
  if (!jobName || !Number.isInteger(maxRows) || maxRows < 1) {
    return [...entries];
  }
  const filtered = entries.filter((entry) => entry.jobName !== jobName);
  return [{ jobName, maxRows }, ...filtered].slice(0, Math.max(1, limit));
}

export async function rememberJobMaxRows(jobName: string, maxRows: number): Promise<void> {
  if (!jobName || !Number.isInteger(maxRows) || maxRows < 1) return;
  const current = await getStorage('jobMaxRows');
  const existing = current[0];
  if (existing?.jobName === jobName && existing.maxRows === maxRows) {
    return;
  }
  await setStorage('jobMaxRows', upsertJobMaxRows(current, jobName, maxRows));
}
