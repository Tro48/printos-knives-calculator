import { computeRowBounds, MIN_REPEAT_LENGTH_MM } from '../features/calculator/rowBounds';
import {
  dispatchInputEvents,
  dispatchPointerSequence,
  setNativeInputValue,
  triggerNativeClick,
} from './domActions';
import { waitForDomCondition } from './domWait';
import { activateMainTab, getActiveMainTabId, type MainTabId } from './generalTabAdapter';
import { readImpositionPreviewUrl, readImpositionSnapshot, type ImpositionSnapshot } from './impositionTabAdapter';
import { parseRowsPerCopy } from './parsers';
import { PRINTOS_IDS, byId } from './selectors';
import {
  findAvailableStepRowsTarget,
  findEditableStepRowsInput,
  findEnabledColumnsValue,
  isAutoCheckboxChecked,
  isAutoCheckboxDisabled,
  isCustomMaskVisible,
  restoreViewportState,
  saveViewportState,
} from './stepRowsDom';

export interface ApplyRowsOptions {
  minRows?: number;
  maxRows?: number;
  timeoutMs?: number;
  isCurrentJob?: () => boolean;
}

export interface ApplyRowsResult {
  ok: boolean;
  reason?: string;
  snapshot?: ImpositionSnapshot;
  initialAutoRows?: number;
  previewImageUrl?: string | null;
}

const DEFAULT_WAIT_MS = 15000;
const STEP_ATTRS = ['disabled', 'readonly', 'style', 'class', 'value'];
const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

function validateAgainstBounds(
  rows: number,
  before: ImpositionSnapshot,
  checkbox: HTMLElement | null,
  options: ApplyRowsOptions,
): string | null {
  if (options.minRows !== undefined && rows < options.minRows) {
    return `Минимум ${options.minRows} ряд. (оттиск от ${MIN_REPEAT_LENGTH_MM} мм).`;
  }
  if (options.maxRows !== undefined && rows > options.maxRows) {
    return `Максимум ${options.maxRows} ряд. (задано до изменений).`;
  }
  if (options.minRows === undefined && before.rowsPerCopy && before.repeatLengthMm) {
    const computed = computeRowBounds(before.rowsPerCopy, before.repeatLengthMm);
    if (computed && rows < computed.minRows) {
      return `Минимум ${computed.minRows} ряд. (оттиск от ${MIN_REPEAT_LENGTH_MM} мм).`;
    }
  }
  if (
    options.maxRows === undefined &&
    checkbox &&
    isAutoCheckboxChecked(checkbox) &&
    before.rowsPerCopy !== null &&
    rows > before.rowsPerCopy
  ) {
    return `Максимум ${before.rowsPerCopy} ряд. (задано до изменений).`;
  }
  return null;
}

function buildUpdatedSnapshot(
  before: ImpositionSnapshot,
  after: ImpositionSnapshot,
  rows: number,
): ImpositionSnapshot {
  const repeatLengthMm =
    after.repeatLengthMm !== null &&
    (after.repeatLengthMm !== before.repeatLengthMm || rows === before.rowsPerCopy)
      ? after.repeatLengthMm
      : before.repeatLengthMm !== null && before.rowsPerCopy
        ? Math.round((before.repeatLengthMm / before.rowsPerCopy) * rows * 100) / 100
        : after.repeatLengthMm;

  return {
    rowsPerCopy: rows,
    repeatLengthMm,
    impositionLoaded: repeatLengthMm !== null,
  };
}

function clickElementOnce(doc: Document, target: HTMLElement): void {
  if (!dispatchPointerSequence(doc, target)) {
    triggerNativeClick(doc, target);
  }
}

function uncheckAutoStepAndRepeat(doc: Document): string | null {
  const checkbox = byId(doc, PRINTOS_IDS.autoStepAndRepeatCheckbox);
  if (!checkbox || !isAutoCheckboxChecked(checkbox)) return null;
  if (isAutoCheckboxDisabled(checkbox)) {
    return 'Автоматическое многократное копирование заблокировано в PrintOS.';
  }
  // Dispatch a single click even if PrintOS updates the checkbox asynchronously.
  clickElementOnce(doc, checkbox);
  return null;
}

async function openStepRowsInput(
  doc: Document,
  rowsTarget: HTMLElement,
  waitMs: number,
  shouldAbort: () => boolean,
): Promise<HTMLInputElement | null> {
  clickElementOnce(doc, rowsTarget);
  let input = findEditableStepRowsInput(doc);
  if (!input && waitMs > 0) {
    input = await waitForDomCondition(doc, () => findEditableStepRowsInput(doc), {
      timeoutMs: waitMs,
      attributeFilter: STEP_ATTRS,
      shouldAbort,
    });
  }
  if (input && waitMs >= 50) {
    await delay(60);
    input = findEditableStepRowsInput(doc) ?? input;
  }
  return input;
}

function isRowChangeApplied(
  doc: Document,
  before: ImpositionSnapshot,
  rows: number,
): ImpositionSnapshot | null {
  if (isCustomMaskVisible(doc)) return null;
  const current = readImpositionSnapshot(doc);
  if (before.rowsPerCopy !== rows) {
    if (
      before.repeatLengthMm !== null &&
      current.repeatLengthMm !== null &&
      current.repeatLengthMm !== before.repeatLengthMm
    ) {
      return current;
    }
    if (before.repeatLengthMm === null) {
      const colsRows = parseRowsPerCopy(byId(doc, PRINTOS_IDS.stepColumnsValue)?.textContent ?? null);
      if (colsRows === rows || current.repeatLengthMm !== null) {
        return current;
      }
    }
    return null;
  }
  return current;
}

export async function applyRowsToImpositionTab(
  doc: Document,
  rows: number,
  options: ApplyRowsOptions = {},
): Promise<ApplyRowsResult> {
  if (!Number.isInteger(rows) || rows < 1) {
    return { ok: false, reason: 'Количество рядов должно быть целым числом от 1.' };
  }
  const isCurrentJob = options.isCurrentJob ?? (() => true);
  const shouldAbort = () => !isCurrentJob();
  if (shouldAbort()) return { ok: false, reason: 'Задание изменилось. Проверьте параметры.' };

  const waitMs = Number.isFinite(options.timeoutMs)
    ? Math.max(0, options.timeoutMs ?? DEFAULT_WAIT_MS)
    : DEFAULT_WAIT_MS;
  const originalTab: MainTabId | null = getActiveMainTabId(doc);
  const viewport = saveViewportState(doc);
  let succeeded = false;

  try {
    if (getActiveMainTabId(doc) !== 'Imposition_acc') activateMainTab(doc, 'Imposition_acc');

    const controlsReady = await waitForDomCondition(
      doc,
      () =>
        byId(doc, PRINTOS_IDS.autoStepAndRepeatCheckbox) ??
        findAvailableStepRowsTarget(doc) ??
        byId(doc, PRINTOS_IDS.stepColumnsValue),
      {
        timeoutMs: waitMs,
        attributeFilter: STEP_ATTRS,
        shouldAbort,
        onRetry: () => {
          if (getActiveMainTabId(doc) !== 'Imposition_acc') activateMainTab(doc, 'Imposition_acc');
        },
      },
    );
    if (!controlsReady) {
      return { ok: false, reason: 'Не удалось открыть настройки рядов на вкладке «Шаг и оттиск».' };
    }
    if (shouldAbort()) return { ok: false, reason: 'Задание изменилось. Проверьте параметры.' };

    const before = readImpositionSnapshot(doc);
    const autoCheckbox = byId(doc, PRINTOS_IDS.autoStepAndRepeatCheckbox);
    const initialAutoRows =
      autoCheckbox && isAutoCheckboxChecked(autoCheckbox) && before.rowsPerCopy !== null
        ? before.rowsPerCopy
        : undefined;
    const boundsError = validateAgainstBounds(rows, before, autoCheckbox, options);
    if (boundsError) return { ok: false, reason: boundsError };

    const uncheckError = uncheckAutoStepAndRepeat(doc);
    if (uncheckError) return { ok: false, reason: uncheckError };

    const stepTrigger = await waitForDomCondition(
      doc,
      () => {
        const cb = byId(doc, PRINTOS_IDS.autoStepAndRepeatCheckbox);
        if (cb && isAutoCheckboxChecked(cb)) return null;
        return findAvailableStepRowsTarget(doc) ?? findEnabledColumnsValue(doc);
      },
      { timeoutMs: waitMs, attributeFilter: STEP_ATTRS, shouldAbort },
    );
    if (!stepTrigger) {
      return { ok: false, reason: 'Поле количества рядов LnP_Step.Rows не стало доступным.' };
    }
    if (shouldAbort()) return { ok: false, reason: 'Задание изменилось. Проверьте параметры.' };

    let rowsTarget = findAvailableStepRowsTarget(doc);
    if (!rowsTarget) {
      clickElementOnce(doc, stepTrigger);
      rowsTarget = await waitForDomCondition(doc, () => findAvailableStepRowsTarget(doc), {
        timeoutMs: waitMs,
        attributeFilter: STEP_ATTRS,
        shouldAbort,
      });
    }
    if (!rowsTarget) {
      return { ok: false, reason: 'Поле количества рядов LnP_Step.Rows не стало доступным.' };
    }
    if (shouldAbort()) return { ok: false, reason: 'Задание изменилось. Проверьте параметры.' };

    const input = await openStepRowsInput(doc, rowsTarget, waitMs, shouldAbort);
    if (!input) {
      return { ok: false, reason: 'Не удалось открыть редактируемое поле количества рядов.' };
    }
    if (shouldAbort()) return { ok: false, reason: 'Задание изменилось. Проверьте параметры.' };

    const value = String(rows);
    setNativeInputValue(doc, input, value);
    dispatchInputEvents(doc, input);
    try {
      input.blur();
    } catch {
      // Blur commits field edits in PrintOS before waiting for recalculation.
    }

    if (waitMs >= 100) {
      await delay(80);
      const latestInput = findEditableStepRowsInput(doc) ?? input;
      if (isCurrentJob() && latestInput.isConnected && latestInput.value !== value) {
        setNativeInputValue(doc, latestInput, value);
        dispatchInputEvents(doc, latestInput);
        try {
          latestInput.blur();
        } catch {
          // Best-effort blur.
        }
      }
    }

    if ((before.rowsPerCopy !== rows || isCustomMaskVisible(doc)) && waitMs >= 100) {
      await waitForDomCondition(doc, () => isRowChangeApplied(doc, before, rows), {
        timeoutMs: waitMs,
        attributeFilter: STEP_ATTRS,
        shouldAbort,
      });
    }
    if (shouldAbort()) return { ok: false, reason: 'Задание изменилось. Проверьте параметры.' };

    const updatedSnapshot = buildUpdatedSnapshot(before, readImpositionSnapshot(doc), rows);
    const previewImageUrl = readImpositionPreviewUrl(doc);
    succeeded = true;
    return { ok: true, snapshot: updatedSnapshot, initialAutoRows, ...(previewImageUrl ? { previewImageUrl } : {}) };
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof Error ? error.message : 'Не удалось изменить количество рядов.',
    };
  } finally {
    if (isCurrentJob()) {
      const targetTab = succeeded ? 'General_acc' : (originalTab ?? 'General_acc');
      try {
        if (getActiveMainTabId(doc) !== targetTab) activateMainTab(doc, targetTab);
      } catch {
        // Restoring the copies tab is best-effort.
      }
      restoreViewportState(doc, viewport);
    }
  }
}
