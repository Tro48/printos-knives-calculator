export interface PrintOsJobSnapshot {
  jobName: string | null;
  currentCopies: number | null;
  currentMeters: number | null;
  rowsPerCopy: number | null;
  repeatLengthMm: number | null;
  impositionLoaded: boolean;
}

export interface CalculatorInput {
  rowsPerCopy: number;
  repeatLengthMm: number;
  streams: number;
  labelsPerRow: number;
  orderQuantity: number;
  isMatteLam: boolean;
  is3D: boolean;
  isSCO: boolean;
  extraMeters: number;
}

export interface CalculatorResult {
  labelsPerCopy: number;
  copyLengthMeters: number;
  baseMeters: number;
  standardAllowanceMeters: number;
  laminationAllowanceMeters: number;
  finishing3DMeters: number;
  finishingSCOMeters: number;
  extraMeters: number;
  totalMeters: number;
  copiesResult: number;
}
