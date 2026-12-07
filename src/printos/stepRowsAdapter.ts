import { computeRowBounds, MIN_REPEAT_LENGTH_MM } from '../features/calculator/rowBounds';
import {
  dispatchInputEvents,
  dispatchPointerSequence,
  setNativeInputValue,
  triggerNativeClick,
} from './domActions';
import { waitForDomCondition } from './domWait';
import { activateMainTab, getActiveMainTabId, type MainTabId } from './generalTabAdapter';
import { readImpositionSnapshot, type ImpositionSnapshot } from './impositionTabAdapter';
import { PRINTOS_IDS, byId } from './selectors';
import {
  findAvailableStepRowsTarget,
  findEditableStepRowsInput,
  isAutoCheckboxChecked,
  isAutoCheckboxDisabled,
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
}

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

function uncheckAutoStepAndRepeat(doc: Document): string | null {
  let checkbox = byId(doc, PRINTOS_IDS.autoStepAndRepeatCheckbox);
  if (!checkbox || !isAutoCheckboxChecked(checkbox)) return null;
  if (isAutoCheckboxDisabled(checkbox)) {
    return 'Автоматическое многократное копирование заблокировано в PrintOS.';
  }
  dispatchPointerSequence(doc, checkbox);
  checkbox = byId(doc, PRINTOS_IDS.autoStepAndRepeatCheckbox);
  if (checkbox && isAutoCheckboxChecked(checkbox)) {
    triggerNativeClick(doc, checkbox);
  }
  return null;
}

async function openStepRowsInput(
  doc: Document,
  rowsTarget: HTMLElement,
  waitMs: number,
): Promise<HTMLInputElement | null> {
  dispatchPointerSequence(doc, rowsTarget);
  let input = findEditableStepRowsInput(doc);
  if (!input && waitMs > 0) {
    input = await waitForDomCondition(doc, () => findEditableStepRowsInput(doc), {
      timeoutMs: Math.min(waitMs, 250),
      attributeFilter: STEP_ATTRS,
    });
  }
  if (!input) {
    triggerNativeClick(doc, rowsTarget);
    input = await waitForDomCondition(doc, () => findEditableStepRowsInput(doc), {
      timeoutMs: waitMs,
      attributeFilter: STEP_ATTRS,
    });
  }
  if (input && waitMs >= 50) {
    await delay(60);
    input = findEditableStepRowsInput(doc) ?? input;
  }
  return input;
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
  if (!isCurrentJob()) return { ok: false, reason: 'Задание изменилось. Проверьте параметры.' };

  const waitMs = Number.isFinite(options.timeoutMs) ? Math.max(0, options.timeoutMs ?? 2000) : 2000;
  const originalTab: MainTabId | null = getActiveMainTabId(doc);
  const viewport = saveViewportState(doc);
  let succeeded = false;

  try {
    if (getActiveMainTabId(doc) !== 'Imposition_acc') activateMainTab(doc, 'Imposition_acc');

    const controlsReady = await waitForDomCondition(
      doc,
      () => byId(doc, PRINTOS_IDS.autoStepAndRepeatCheckbox) ?? findAvailableStepRowsTarget(doc),
      {
        timeoutMs: waitMs,
        attributeFilter: STEP_ATTRS,
        onRetry: () => {
          if (getActiveMainTabId(doc) !== 'Imposition_acc') activateMainTab(doc, 'Imposition_acc');
        },
      },
    );
    if (!controlsReady) {
      return { ok: false, reason: 'Не удалось открыть настройки рядов на вкладке «Шаг и оттиск».' };
    }
    if (!isCurrentJob()) return { ok: false, reason: 'Задание изменилось. Проверьте параметры.' };

    const before = readImpositionSnapshot(doc);
    const boundsError = validateAgainstBounds(
      rows,
      before,
      byId(doc, PRINTOS_IDS.autoStepAndRepeatCheckbox),
      options,
    );
    if (boundsError) return { ok: false, reason: boundsError };

    const uncheckError = uncheckAutoStepAndRepeat(doc);
    if (uncheckError) return { ok: false, reason: uncheckError };

    const rowsTarget = await waitForDomCondition(doc, () => findAvailableStepRowsTarget(doc), {
      timeoutMs: waitMs,
      attributeFilter: STEP_ATTRS,
      onRetry: () => {
        const columnsRow = byId(doc, PRINTOS_IDS.stepColumnsRow);
        if (columnsRow && !columnsRow.classList.contains('disabled')) {
          dispatchPointerSequence(doc, byId(doc, PRINTOS_IDS.stepColumnsValue) ?? columnsRow);
        }
      },
    });
    if (!rowsTarget) {
      return { ok: false, reason: 'Поле количества рядов LnP_Step.Rows не стало доступным.' };
    }
    if (!isCurrentJob()) return { ok: false, reason: 'Задание изменилось. Проверьте параметры.' };

    const input = await openStepRowsInput(doc, rowsTarget, waitMs);
    if (!input) {
      return { ok: false, reason: 'Не удалось открыть редактируемое поле количества рядов.' };
    }
    if (!isCurrentJob()) return { ok: false, reason: 'Задание изменилось. Проверьте параметры.' };

    const value = String(rows);
    setNativeInputValue(doc, input, value);
    dispatchInputEvents(doc, input);

    if (waitMs >= 100) {
      await delay(80);
      const latestInput = findEditableStepRowsInput(doc) ?? input;
      if (isCurrentJob() && latestInput.isConnected && latestInput.value !== value) {
        setNativeInputValue(doc, latestInput, value);
        dispatchInputEvents(doc, latestInput);
      }
    }

    if (before.rowsPerCopy !== rows && waitMs >= 100) {
      await waitForDomCondition(
        doc,
        () => {
          const current = readImpositionSnapshot(doc);
          return current.repeatLengthMm !== null && current.repeatLengthMm !== before.repeatLengthMm
            ? current
            : null;
        },
        { timeoutMs: Math.min(waitMs, 600), attributeFilter: STEP_ATTRS },
      );
    }

    const updatedSnapshot = buildUpdatedSnapshot(before, readImpositionSnapshot(doc), rows);
    try {
      input.blur();
    } catch {
      // Blur is best-effort before returning to General tab.
    }

    succeeded = true;
    return { ok: true, snapshot: updatedSnapshot };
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
