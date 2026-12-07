export const MIN_REPEAT_LENGTH_MM = 480;

export interface RowBounds {
  minRows: number;
  maxRows: number;
  stepLengthMm: number;
}

/**
 * Computes valid row bounds from the job's initial row count and repeat length.
 * Minimum rows ensures repeat length stays >= 480 mm; maximum rows is the initial count.
 */
export function computeRowBounds(
  initialRows: number,
  initialRepeatLengthMm: number,
  maxRowsOverride?: number,
): RowBounds | null {
  if (
    !Number.isInteger(initialRows) ||
    initialRows < 1 ||
    !Number.isFinite(initialRepeatLengthMm) ||
    initialRepeatLengthMm <= 0
  ) {
    return null;
  }

  const stepLengthMm = initialRepeatLengthMm / initialRows;
  const minRows = Math.max(
    1,
    Math.ceil((MIN_REPEAT_LENGTH_MM - 1e-6) / stepLengthMm),
  );
  const maxRows =
    maxRowsOverride !== undefined &&
    Number.isInteger(maxRowsOverride) &&
    maxRowsOverride >= initialRows
      ? maxRowsOverride
      : initialRows;

  return {
    minRows,
    maxRows,
    stepLengthMm,
  };
}

export function estimateRepeatLengthMm(bounds: RowBounds, rows: number): number {
  return Math.round(bounds.stepLengthMm * rows * 100) / 100;
}

export function validateRowsInput(
  raw: string,
  bounds: RowBounds | null,
): { value: number | null; error?: string } {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    return { value: null, error: 'Введите целое число от 1.' };
  }

  const value = Number(trimmed);
  if (!Number.isSafeInteger(value) || value < 1) {
    return { value: null, error: 'Введите целое число от 1.' };
  }

  if (bounds) {
    if (bounds.minRows > bounds.maxRows) {
      return {
        value: null,
        error: `Текущая длина оттиска меньше ${MIN_REPEAT_LENGTH_MM} мм.`,
      };
    }
    if (value < bounds.minRows) {
      return {
        value: null,
        error: `Минимум ${bounds.minRows} ряд. (оттиск от ${MIN_REPEAT_LENGTH_MM} мм).`,
      };
    }
    if (value > bounds.maxRows) {
      return {
        value: null,
        error: `Максимум ${bounds.maxRows} ряд. (задано до изменений).`,
      };
    }
  }

  return { value };
}
