function toFiniteNumber(value: string): number | null {
  const parsed = Number.parseFloat(value.replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : null;
}

function firstPositiveInteger(text: string): number | null {
  const tokens = text.match(/-?\d+/g);
  if (!tokens) {
    return null;
  }

  for (const token of tokens) {
    const value = Number.parseInt(token, 10);
    if (Number.isFinite(value) && value > 0) {
      return value;
    }
  }

  return null;
}

/** Extracts the first positive integer, e.g. `"Копии: 25"` -> `25`. */
export function parseCopiesText(text: string | null | undefined): number | null {
  if (typeof text !== 'string' || text.trim() === '') {
    return null;
  }

  return firstPositiveInteger(text);
}

/** Extracts a decimal number, e.g. `"25,5 м"` -> `25.5`. */
export function parseMetersText(text: string | null | undefined): number | null {
  if (typeof text !== 'string') {
    return null;
  }

  const match = text.match(/-?\d+(?:[.,]\d+)?/);
  return match ? toFiniteNumber(match[0]) : null;
}

/** Parses a strict positive integer string, e.g. `"6"` -> `6`. */
export function parsePositiveInteger(
  text: string | null | undefined,
): number | null {
  if (typeof text !== 'string') {
    return null;
  }

  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }

  const value = Number.parseInt(trimmed, 10);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

/** Extracts rows from `"1 x 10"` / `"2 × 8"` -> `10` / `8`. */
export function parseRowsPerCopy(
  text: string | null | undefined,
): number | null {
  if (typeof text !== 'string') {
    return null;
  }

  const match = text.match(/\d+\s*[xх×]\s*(\d+)/i);
  if (!match?.[1]) {
    return null;
  }

  const rows = Number.parseInt(match[1], 10);
  return Number.isFinite(rows) && rows > 0 ? rows : null;
}

/**
 * Extracts the repeat (vertical) length in millimetres from values such as
 * `"(↔) 304.4 x (↕) 963.08 мм"` -> `963.08`.
 */
export function parseRepeatLengthMm(
  text: string | null | undefined,
): number | null {
  if (typeof text !== 'string' || text.trim() === '') {
    return null;
  }

  const normalized = text.replace(/,/g, '.');
  const candidates = [
    normalized.match(/\u2195\s*\)?\s*(\d+(?:\.\d+)?)/),
    normalized.match(/[xх×]\s*(\d+(?:\.\d+)?)/i),
  ];

  for (const candidate of candidates) {
    if (candidate?.[1]) {
      const value = toFiniteNumber(candidate[1]);
      if (value !== null && value > 0) {
        return value;
      }
    }
  }

  const numbers = normalized.match(/\d+(?:\.\d+)?/g);
  if (numbers && numbers.length >= 2) {
    const value = toFiniteNumber(numbers[1] ?? '');
    if (value !== null && value > 0) {
      return value;
    }
  }

  return null;
}
