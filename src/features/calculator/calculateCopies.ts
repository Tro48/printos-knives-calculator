import type { CalculatorInput, CalculatorResult } from '../../shared/types/calculator';

function isFinitePositive(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

function isValidInput(input: CalculatorInput): boolean {
  return (
    isFinitePositive(input.rowsPerCopy) &&
    isFinitePositive(input.repeatLengthMm) &&
    Number.isFinite(input.streams) &&
    input.streams >= 1 &&
    Number.isFinite(input.labelsPerRow) &&
    input.labelsPerRow >= 1 &&
    Number.isFinite(input.orderQuantity) &&
    input.orderQuantity >= 1 &&
    Number.isFinite(input.extraMeters) &&
    input.extraMeters >= 0
  );
}

export function calculateCopies(input: CalculatorInput): CalculatorResult | null {
  if (!isValidInput(input)) {
    return null;
  }

  const labelsPerCopy = input.streams * input.labelsPerRow * input.rowsPerCopy;
  const copyLengthMeters = input.repeatLengthMm / 1000;
  const baseMeters = (input.orderQuantity / labelsPerCopy) * copyLengthMeters;

  const standardAllowanceMeters =
    baseMeters > 500
      ? 0.05 * baseMeters
      : Math.max(10, 0.1 * baseMeters);

  const laminationAllowanceMeters = input.isMatteLam
    ? Math.max(30, standardAllowanceMeters)
    : standardAllowanceMeters;

  const finishing3DMeters = input.is3D ? 70 : 0;
  const finishingSCOMeters = input.isSCO ? 100 : 0;
  const extraMeters = input.extraMeters;

  const totalMeters =
    baseMeters +
    laminationAllowanceMeters +
    finishing3DMeters +
    finishingSCOMeters +
    extraMeters;

  const copiesResult = Math.ceil(totalMeters / copyLengthMeters);

  return {
    labelsPerCopy,
    copyLengthMeters,
    baseMeters,
    standardAllowanceMeters,
    laminationAllowanceMeters,
    finishing3DMeters,
    finishingSCOMeters,
    extraMeters,
    totalMeters,
    copiesResult,
  };
}
