import { describe, expect, it } from 'vitest';
import { recalculateCopiesForRows } from '../src/features/calculator/calculateCopies';
import { findJobMaxRows, upsertJobMaxRows } from '../src/features/calculator/jobMaxRowsCache';
import {
  computeRowBounds,
  estimateRepeatLengthMm,
  validateRowsInput,
} from '../src/features/calculator/rowBounds';

describe('rowBounds', () => {
  it('computes minimum rows for >= 480 mm repeat length and keeps initial max rows', () => {
    const bounds = computeRowBounds(10, 963.08);
    expect(bounds).not.toBeNull();
    expect(bounds!.minRows).toBe(5);
    expect(bounds!.maxRows).toBe(10);
    expect(estimateRepeatLengthMm(bounds!, 5)).toBe(481.54);
    expect(estimateRepeatLengthMm(bounds!, 6)).toBe(577.85);
  });

  it('allows exact 480 mm boundary without rounding up', () => {
    const bounds = computeRowBounds(10, 960);
    expect(bounds).not.toBeNull();
    expect(bounds!.minRows).toBe(5);
    expect(bounds!.maxRows).toBe(10);
    expect(validateRowsInput('5', bounds)).toEqual({ value: 5 });
    expect(validateRowsInput('4', bounds).value).toBeNull();
  });

  it('rejects non-integers, below minRows, above maxRows, and < 480 mm initial repeats', () => {
    const bounds = computeRowBounds(10, 963.08)!;
    expect(validateRowsInput('', bounds).value).toBeNull();
    expect(validateRowsInput('0', bounds).value).toBeNull();
    expect(validateRowsInput('5.5', bounds).value).toBeNull();
    expect(validateRowsInput('4', bounds).error).toMatch(/Минимум 5/);
    expect(validateRowsInput('11', bounds).error).toMatch(/Максимум 10/);
    expect(validateRowsInput('6', bounds)).toEqual({ value: 6 });

    const tooShort = computeRowBounds(4, 400)!;
    expect(tooShort.minRows).toBe(5);
    expect(tooShort.maxRows).toBe(4);
    expect(validateRowsInput('4', tooShort).error).toMatch(/меньше 480/);
  });

  it('returns null bounds for invalid initial parameters', () => {
    expect(computeRowBounds(0, 960)).toBeNull();
    expect(computeRowBounds(1.5, 960)).toBeNull();
    expect(computeRowBounds(10, 0)).toBeNull();
  });

  it('supports cached maxRowsOverride, recalculates copies for rows, and maintains MRU cache', () => {
    const restored = computeRowBounds(6, 577.85, 10);
    expect(restored?.minRows).toBe(5);
    expect(restored?.maxRows).toBe(10);
    expect(computeRowBounds(6, 577.85, 4)?.maxRows).toBe(6);

    expect(recalculateCopiesForRows(160, 10, 6)).toBe(270);
    expect(recalculateCopiesForRows(160, 10, 10)).toBe(160);
    expect(recalculateCopiesForRows(100, 10, 5)).toBe(200);
    expect(recalculateCopiesForRows(0, 10, 6)).toBeNull();

    let cache = upsertJobMaxRows([], 'A.pdf', 10, 2);
    cache = upsertJobMaxRows(cache, 'B.pdf', 8, 2);
    cache = upsertJobMaxRows(cache, 'C.pdf', 12, 2);
    expect(cache).toEqual([{ jobName: 'C.pdf', maxRows: 12 }, { jobName: 'B.pdf', maxRows: 8 }]);
    expect(findJobMaxRows(cache, 'B.pdf')).toBe(8);
    expect(findJobMaxRows(cache, 'A.pdf')).toBeUndefined();
  });
});
