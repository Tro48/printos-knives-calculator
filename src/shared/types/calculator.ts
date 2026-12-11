import type { FinishingOption } from './settings';

export interface PrintOsJobSnapshot {
  jobName: string | null;
  currentCopies: number | null;
  currentMeters: number | null;
  rowsPerCopy: number | null;
  repeatLengthMm: number | null;
  impositionLoaded: boolean;
  previewImageUrl?: string | null;
}

export interface CalculatorInput {
  rowsPerCopy: number;
  repeatLengthMm: number;
  streams: number;
  labelsPerRow: number;
  orderQuantity: number;
  isMatteLam?: boolean;
  is3D?: boolean;
  isSCO?: boolean;
  extraMeters: number;
  selectedFinishing?: readonly Pick<FinishingOption, 'meters' | 'mode'>[];
}

export interface CalculatorResult {
  labelsPerCopy: number;
  copyLengthMeters: number;
  baseMeters: number;
  standardAllowanceMeters: number;
  laminationAllowanceMeters: number;
  finishing3DMeters: number;
  finishingSCOMeters: number;
  finishingAddMeters: number;
  extraMeters: number;
  totalMeters: number;
  copiesResult: number;
}
