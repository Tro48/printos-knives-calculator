const SEMVER_PATTERN =
  /^v?(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/i;

export function normalizeSemver(tag: string): [number, number, number] | null {
  const match = SEMVER_PATTERN.exec(tag.trim());
  if (!match) {
    return null;
  }

  const major = match[1];
  const minor = match[2];
  const patch = match[3];
  if (major === undefined || minor === undefined || patch === undefined) {
    return null;
  }

  return [Number(major), Number(minor), Number(patch)];
}

export function isNewerVersion(latestTag: string, currentVersion: string): boolean {
  const latest = normalizeSemver(latestTag);
  const current = normalizeSemver(currentVersion);
  if (!latest || !current) {
    return false;
  }

  if (latest[0] !== current[0]) {
    return latest[0] > current[0];
  }
  if (latest[1] !== current[1]) {
    return latest[1] > current[1];
  }
  return latest[2] > current[2];
}
