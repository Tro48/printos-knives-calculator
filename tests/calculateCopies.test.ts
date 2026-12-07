import { describe, expect, it } from 'vitest';
import { calculateCopies } from '../src/features/calculator/calculateCopies';
import type {
  CalculatorInput,
  CalculatorResult,
} from '../src/shared/types/calculator';

const controlInput: CalculatorInput = {
  rowsPerCopy: 10,
  repeatLengthMm: 963.08,
  streams: 15,
  labelsPerRow: 5,
  orderQuantity: 30_000,
  isMatteLam: true,
  is3D: true,
  isSCO: false,
  extraMeters: 15,
};

function withInput(overrides: Partial<CalculatorInput>): CalculatorInput {
  return { ...controlInput, ...overrides };
}

function calculate(input: CalculatorInput): CalculatorResult {
  const result = calculateCopies(input);
  if (result === null) {
    throw new Error('Expected calculateCopies to return a result');
  }
  return result;
}

function singleLabelInput(orderQuantity: number): CalculatorInput {
  return withInput({
    rowsPerCopy: 1,
    repeatLengthMm: 1000,
    streams: 1,
    labelsPerRow: 1,
    orderQuantity,
    isMatteLam: false,
    is3D: false,
    isSCO: false,
    extraMeters: 0,
  });
}

describe('calculateCopies: control example from design.md section 4.2', () => {
  it('reproduces every published intermediate and final value', () => {
    const result = calculate(controlInput);

    expect(result.labelsPerCopy).toBe(750);
    expect(result.copyLengthMeters).toBeCloseTo(0.96308, 12);
    expect(result.baseMeters).toBeCloseTo(38.5232, 10);
    expect(result.standardAllowanceMeters).toBe(10);
    expect(result.laminationAllowanceMeters).toBe(30);
    expect(result.finishing3DMeters).toBe(70);
    expect(result.finishingSCOMeters).toBe(0);
    expect(result.extraMeters).toBe(15);
    expect(result.totalMeters).toBeCloseTo(153.5232, 10);
    expect(result.copiesResult).toBe(160);
  });
});

describe('calculateCopies: standard allowance boundaries', () => {
  it('clamps the 10% allowance to 10 m when 0.1 * baseMeters < 10', () => {
    const result = calculate(singleLabelInput(50));

    expect(result.baseMeters).toBeCloseTo(50, 10);
    expect(result.standardAllowanceMeters).toBe(10);
    expect(result.totalMeters).toBeCloseTo(60, 10);
    expect(result.copiesResult).toBe(60);
  });

  it('uses 0.1 * baseMeters when it exceeds 10 m and baseMeters <= 500', () => {
    const result = calculate(singleLabelInput(200));

    expect(result.baseMeters).toBeCloseTo(200, 10);
    expect(result.standardAllowanceMeters).toBeCloseTo(20, 10);
    expect(result.totalMeters).toBeCloseTo(220, 10);
    expect(result.copiesResult).toBe(220);
  });

  it('uses 5% when baseMeters > 500', () => {
    const result = calculate(singleLabelInput(1000));

    expect(result.baseMeters).toBeCloseTo(1000, 10);
    expect(result.standardAllowanceMeters).toBeCloseTo(50, 10);
    expect(result.totalMeters).toBeCloseTo(1050, 10);
    expect(result.copiesResult).toBe(1050);
  });

  it('treats exactly 500 m as the 10% branch and 501 m as the 5% branch', () => {
    const atBoundary = calculate(singleLabelInput(500));
    const overBoundary = calculate(singleLabelInput(501));

    expect(atBoundary.standardAllowanceMeters).toBeCloseTo(50, 10);
    expect(overBoundary.standardAllowanceMeters).toBeCloseTo(25.05, 10);
  });
});

describe('calculateCopies: finishing options', () => {
  it('raises the lamination allowance to 30 m when the standard allowance is below 30', () => {
    const result = calculate(
      withInput({
        ...singleLabelInput(200),
        isMatteLam: true,
      }),
    );

    expect(result.standardAllowanceMeters).toBeCloseTo(20, 10);
    expect(result.laminationAllowanceMeters).toBe(30);
    expect(result.totalMeters).toBeCloseTo(230, 10);
  });

  it('keeps the standard allowance when it exceeds 30 m and matte lamination is on', () => {
    const result = calculate(
      withInput({
        ...singleLabelInput(1000),
        isMatteLam: true,
      }),
    );

    expect(result.standardAllowanceMeters).toBeCloseTo(50, 10);
    expect(result.laminationAllowanceMeters).toBeCloseTo(50, 10);
    expect(result.totalMeters).toBeCloseTo(1050, 10);
  });

  it('does not raise lamination allowance when matte lamination is off', () => {
    const result = calculate(singleLabelInput(200));

    expect(result.laminationAllowanceMeters).toBeCloseTo(20, 10);
  });

  it('adds 100 m for SCO', () => {
    const result = calculate(
      withInput({
        ...singleLabelInput(100),
        isSCO: true,
      }),
    );

    expect(result.finishingSCOMeters).toBe(100);
    expect(result.totalMeters).toBeCloseTo(210, 10);
    expect(result.copiesResult).toBe(210);
  });

  it('combines 3D + SCO + matte lamination + extra meters', () => {
    const result = calculate(withInput({ isSCO: true, extraMeters: 15 }));

    expect(result.baseMeters).toBeCloseTo(38.5232, 10);
    expect(result.standardAllowanceMeters).toBe(10);
    expect(result.laminationAllowanceMeters).toBe(30);
    expect(result.finishing3DMeters).toBe(70);
    expect(result.finishingSCOMeters).toBe(100);
    expect(result.extraMeters).toBe(15);
    expect(result.totalMeters).toBeCloseTo(253.5232, 10);
    expect(result.copiesResult).toBe(270);
  });
});

describe('calculateCopies: configurable finishing selection', () => {
  it('combines custom minimum allowances with additive rules', () => {
    const result = calculate(
      withInput({
        ...singleLabelInput(200),
        selectedFinishing: [
          { meters: 45, mode: 'min_allowance' },
          { meters: 25, mode: 'min_allowance' },
          { meters: 70, mode: 'add' },
          { meters: 15, mode: 'add' },
        ],
      }),
    );

    expect(result.standardAllowanceMeters).toBeCloseTo(20, 10);
    expect(result.laminationAllowanceMeters).toBe(45);
    expect(result.finishingAddMeters).toBe(85);
    expect(result.finishing3DMeters).toBe(0);
    expect(result.finishingSCOMeters).toBe(0);
    expect(result.totalMeters).toBeCloseTo(330, 10);
    expect(result.copiesResult).toBe(330);
  });

  it('uses only the standard allowance when the selection is empty', () => {
    const result = calculate(
      withInput({ ...singleLabelInput(200), selectedFinishing: [] }),
    );

    expect(result.laminationAllowanceMeters).toBeCloseTo(20, 10);
    expect(result.finishingAddMeters).toBe(0);
    expect(result.totalMeters).toBeCloseTo(220, 10);
    expect(result.copiesResult).toBe(220);
  });
});

describe('calculateCopies: invalid inputs', () => {
  const invalidCases: Array<{ label: string; overrides: Partial<CalculatorInput> }> = [
    { label: 'rowsPerCopy = 0', overrides: { rowsPerCopy: 0 } },
    { label: 'rowsPerCopy < 0', overrides: { rowsPerCopy: -1 } },
    { label: 'rowsPerCopy = NaN', overrides: { rowsPerCopy: Number.NaN } },
    {
      label: 'rowsPerCopy = Infinity',
      overrides: { rowsPerCopy: Number.POSITIVE_INFINITY },
    },
    { label: 'repeatLengthMm = 0', overrides: { repeatLengthMm: 0 } },
    { label: 'repeatLengthMm < 0', overrides: { repeatLengthMm: -1 } },
    { label: 'repeatLengthMm = NaN', overrides: { repeatLengthMm: Number.NaN } },
    {
      label: 'repeatLengthMm = Infinity',
      overrides: { repeatLengthMm: Number.POSITIVE_INFINITY },
    },
    { label: 'streams = 0', overrides: { streams: 0 } },
    { label: 'streams < 0', overrides: { streams: -1 } },
    { label: 'streams = NaN', overrides: { streams: Number.NaN } },
    {
      label: 'streams = Infinity',
      overrides: { streams: Number.POSITIVE_INFINITY },
    },
    { label: 'labelsPerRow = 0', overrides: { labelsPerRow: 0 } },
    { label: 'labelsPerRow < 0', overrides: { labelsPerRow: -1 } },
    { label: 'labelsPerRow = NaN', overrides: { labelsPerRow: Number.NaN } },
    {
      label: 'labelsPerRow = Infinity',
      overrides: { labelsPerRow: Number.POSITIVE_INFINITY },
    },
    { label: 'orderQuantity = 0', overrides: { orderQuantity: 0 } },
    { label: 'orderQuantity < 0', overrides: { orderQuantity: -1 } },
    { label: 'orderQuantity = NaN', overrides: { orderQuantity: Number.NaN } },
    {
      label: 'orderQuantity = Infinity',
      overrides: { orderQuantity: Number.POSITIVE_INFINITY },
    },
    { label: 'extraMeters < 0', overrides: { extraMeters: -1 } },
    { label: 'extraMeters = NaN', overrides: { extraMeters: Number.NaN } },
    {
      label: 'extraMeters = Infinity',
      overrides: { extraMeters: Number.POSITIVE_INFINITY },
    },
    {
      label: 'selectedFinishing meters < 0',
      overrides: { selectedFinishing: [{ meters: -1, mode: 'add' }] },
    },
    {
      label: 'selectedFinishing meters = NaN',
      overrides: { selectedFinishing: [{ meters: Number.NaN, mode: 'min_allowance' }] },
    },
  ];

  for (const { label, overrides } of invalidCases) {
    it(`returns null for ${label}`, () => {
      expect(calculateCopies(withInput(overrides))).toBeNull();
    });
  }

  it('accepts extraMeters = 0', () => {
    const result = calculate(withInput({ extraMeters: 0 }));

    expect(result.extraMeters).toBe(0);
    expect(result.copiesResult).toBe(150);
  });

  it('rounds copies up to the nearest ten', () => {
    expect(calculate(singleLabelInput(100)).copiesResult).toBe(110);
    expect(calculate(singleLabelInput(101)).copiesResult).toBe(120);
    expect(calculate(singleLabelInput(109)).copiesResult).toBe(120);
    expect(calculate(singleLabelInput(110)).copiesResult).toBe(130);
  });
});
