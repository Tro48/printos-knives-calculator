interface ParsedHost {
  host: string;
  port: string | null;
}

export function normalizeHostEntry(entry: string): string {
  let value = entry.trim().toLowerCase();
  value = value.replace(/^[a-z][a-z0-9+.-]*:\/\//, '');
  value = value.replace(/^\/\//, '');

  const specialIndex = value.search(/[/?#]/);
  if (specialIndex !== -1) {
    value = value.slice(0, specialIndex);
  }

  return value.replace(/\/+$/, '').trim();
}

function splitHostPort(value: string): ParsedHost {
  const normalized = value.trim().toLowerCase();

  if (normalized.startsWith('[')) {
    const closingBracket = normalized.indexOf(']');
    if (closingBracket !== -1) {
      const host = normalized.slice(0, closingBracket + 1);
      const rest = normalized.slice(closingBracket + 1);
      const port = rest.startsWith(':') ? rest.slice(1) : '';
      return {
        host,
        port: /^\d+$/.test(port) ? port : null,
      };
    }
  }

  const colonIndex = normalized.indexOf(':');
  if (colonIndex !== -1 && colonIndex === normalized.lastIndexOf(':')) {
    const port = normalized.slice(colonIndex + 1);
    if (/^\d+$/.test(port)) {
      return {
        host: normalized.slice(0, colonIndex),
        port,
      };
    }
  }

  return { host: normalized, port: null };
}

function matchesWildcard(
  entry: string,
  locationHost: string,
  locationHostname: string,
): boolean {
  if (!entry.startsWith('*.')) {
    return false;
  }

  const wildcard = splitHostPort(entry.slice(2));
  if (wildcard.host === '') {
    return false;
  }

  const location = splitHostPort(locationHost);
  const hostname = locationHostname.trim().toLowerCase().replace(/\.$/, '');
  const targetHost = hostname;

  if (wildcard.port !== null && location.port !== wildcard.port) {
    return false;
  }

  return (
    targetHost.length > wildcard.host.length &&
    targetHost.endsWith(`.${wildcard.host}`)
  );
}

export function isHostAllowed(
  locationHost: string,
  locationHostname: string,
  allowedHosts: readonly string[],
): boolean {
  const host = locationHost.trim().toLowerCase();
  const hostname = locationHostname.trim().toLowerCase().replace(/\.$/, '');
  if (hostname === '') {
    return false;
  }

  for (const rawEntry of allowedHosts) {
    const entry = normalizeHostEntry(rawEntry);
    if (entry === '') {
      continue;
    }

    if (entry.startsWith('*.')) {
      if (matchesWildcard(entry, host, hostname)) {
        return true;
      }
      continue;
    }

    const allowed = splitHostPort(entry);
    if (allowed.port !== null) {
      const location = splitHostPort(host);
      if (location.host === allowed.host && location.port === allowed.port) {
        return true;
      }
    } else if (hostname === allowed.host) {
      return true;
    }
  }

  return false;
}
