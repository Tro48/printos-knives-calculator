import type { CalculatorInput, CalculatorResult } from '../../shared/types/calculator';
import type { FinishingOption } from '../../shared/types/settings';

type SelectedFinishing = Pick<FinishingOption, 'meters' | 'mode'>;

function isFinitePositive(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

function hasValidFinishing(finishing: readonly SelectedFinishing[]): boolean {
  return finishing.every((item) => Number.isFinite(item.meters) && item.meters >= 0);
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
    input.extraMeters >= 0 &&
    (!input.selectedFinishing || hasValidFinishing(input.selectedFinishing))
  );
}

function calculateLaminationAllowance(
  standardAllowanceMeters: number,
  selectedFinishing: readonly SelectedFinishing[] | undefined,
  isMatteLam: boolean | undefined,
): number {
  if (!selectedFinishing) {
    return isMatteLam ? Math.max(30, standardAllowanceMeters) : standardAllowanceMeters;
  }
  const minimums = selectedFinishing
    .filter((item) => item.mode === 'min_allowance')
    .map((item) => item.meters);
  return minimums.length > 0
    ? Math.max(standardAllowanceMeters, ...minimums)
    : standardAllowanceMeters;
}

function calculateAdditiveMeters(
  selectedFinishing: readonly SelectedFinishing[] | undefined,
  is3D: boolean | undefined,
  isSCO: boolean | undefined,
): number {
  if (selectedFinishing) {
    return selectedFinishing
      .filter((item) => item.mode === 'add')
      .reduce((sum, item) => sum + item.meters, 0);
  }
  return (is3D ? 70 : 0) + (isSCO ? 100 : 0);
}

export function roundCopiesUpToTens(rawCopies: number): number {
  return Math.ceil(rawCopies / 10) * 10;
}

/**
 * Recalculates copies when only rowsPerCopy changes on a saved job, keeping total
 * printed rows (and all previously included allowances) at least constant.
 */
export function recalculateCopiesForRows(
  baselineCopies: number,
  baselineRows: number,
  newRows: number,
): number | null {
  if (
    !Number.isSafeInteger(baselineCopies) ||
    baselineCopies < 1 ||
    !Number.isSafeInteger(baselineRows) ||
    baselineRows < 1 ||
    !Number.isSafeInteger(newRows) ||
    newRows < 1
  ) {
    return null;
  }

  const rawCopies = Math.ceil((baselineCopies * baselineRows) / newRows);
  const rounded = roundCopiesUpToTens(rawCopies);
  return Number.isSafeInteger(rounded) ? rounded : null;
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

  const selectedFinishing = input.selectedFinishing;
  const laminationAllowanceMeters = calculateLaminationAllowance(
    standardAllowanceMeters,
    selectedFinishing,
    input.isMatteLam,
  );
  const finishing3DMeters = !selectedFinishing && input.is3D ? 70 : 0;
  const finishingSCOMeters = !selectedFinishing && input.isSCO ? 100 : 0;
  const finishingAddMeters = calculateAdditiveMeters(
    selectedFinishing,
    input.is3D,
    input.isSCO,
  );
  const extraMeters = input.extraMeters;

  const totalMeters =
    baseMeters +
    laminationAllowanceMeters +
    finishingAddMeters +
    extraMeters;

  const rawCopies = Math.ceil(totalMeters / copyLengthMeters);
  const copiesResult = roundCopiesUpToTens(rawCopies);

  return {
    labelsPerCopy,
    copyLengthMeters,
    baseMeters,
    standardAllowanceMeters,
    laminationAllowanceMeters,
    finishing3DMeters,
    finishingSCOMeters,
    finishingAddMeters,
    extraMeters,
    totalMeters,
    copiesResult,
  };
}
