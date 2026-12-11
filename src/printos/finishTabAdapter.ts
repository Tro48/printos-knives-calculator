import {
  dispatchInputEvents,
  dispatchPointerSequence,
  isEditableTextInput,
  setNativeInputValue,
  triggerNativeClick,
} from './domActions';
import { waitForDomCondition } from './domWait';
import { activateMainTab, getActiveMainTabId, type MainTabId } from './generalTabAdapter';
import { parseCopiesText } from './parsers';
import { PRINTOS_IDS, byId } from './selectors';
import {
  isCustomMaskVisible,
  isElementVisible,
  restoreViewportState,
  saveViewportState,
} from './stepRowsDom';

export interface FinishTabSnapshot {
  leadInSheets: number | null;
  leadOutSheets: number | null;
  printingSequence: string | null;
  dieCutInputInks: string | null;
  dieCutOutputInks: string | null;
}

export interface ApplyCutOptions {
  useLeadIn?: boolean;
  timeoutMs?: number;
  isCurrentJob?: () => boolean;
}

export interface ApplyCutResult {
  ok: boolean;
  reason?: string;
  sheets?: number;
  target?: 'leadIn' | 'leadOut';
}

interface CutTargetSpec {
  target: 'leadIn' | 'leadOut';
  row: string;
  valueCp: string;
  value: string;
  input: string;
  key: 'LeadIn' | 'LeadOut';
}

const CUT_TARGETS: Record<'leadIn' | 'leadOut', CutTargetSpec> = {
  leadIn: {
    target: 'leadIn',
    row: PRINTOS_IDS.finishLeadInSheetsRow,
    valueCp: PRINTOS_IDS.finishLeadInSheetsValueCp,
    value: PRINTOS_IDS.finishLeadInSheetsValue,
    input: PRINTOS_IDS.finishLeadInSheetsInput,
    key: 'LeadIn',
  },
  leadOut: {
    target: 'leadOut',
    row: PRINTOS_IDS.finishLeadOutSheetsRow,
    valueCp: PRINTOS_IDS.finishLeadOutSheetsValueCp,
    value: PRINTOS_IDS.finishLeadOutSheetsValue,
    input: PRINTOS_IDS.finishLeadOutSheetsInput,
    key: 'LeadOut',
  },
};

const DEFAULT_WAIT_MS = 5000;
const FINISH_ATTRS = ['disabled', 'readonly', 'style', 'class', 'value'];
const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

function readText(doc: Document, id: string): string | null {
  const text = byId(doc, id)?.textContent?.trim();
  return text ? text : null;
}

export function readFinishTabSnapshot(doc: Document): FinishTabSnapshot {
  try {
    const leadInText =
      readText(doc, PRINTOS_IDS.finishLeadInSheetsValue) ??
      readText(doc, PRINTOS_IDS.finishLeadInSheetsRow);
    const leadOutText =
      readText(doc, PRINTOS_IDS.finishLeadOutSheetsValue) ??
      readText(doc, PRINTOS_IDS.finishLeadOutSheetsRow);

    return {
      leadInSheets: parseCopiesText(leadInText),
      leadOutSheets: parseCopiesText(leadOutText),
      printingSequence:
        readText(doc, PRINTOS_IDS.finishPrintingSequenceValue) ??
        readText(doc, PRINTOS_IDS.finishPrintingSequenceImage),
      dieCutInputInks: readText(doc, PRINTOS_IDS.finishDieCutInputInksValue),
      dieCutOutputInks: readText(doc, PRINTOS_IDS.finishDieCutOutputInksValue),
    };
  } catch {
    return {
      leadInSheets: null,
      leadOutSheets: null,
      printingSequence: null,
      dieCutInputInks: null,
      dieCutOutputInks: null,
    };
  }
}

function clickElementOnce(doc: Document, target: HTMLElement): void {
  if (!dispatchPointerSequence(doc, target)) {
    triggerNativeClick(doc, target);
  }
}

function isCutTargetDisabled(doc: Document, spec: CutTargetSpec): boolean {
  const row = byId(doc, spec.row);
  const valueCp = byId(doc, spec.valueCp);
  const value = byId(doc, spec.value);
  return [row, valueCp, value].some(
    (el) =>
      el !== null &&
      (el.classList.contains('disabled') ||
        el.classList.contains('is-disabled') ||
        el.classList.contains('control_value_disabled')),
  );
}

function findCutTrigger(doc: Document, spec: CutTargetSpec): HTMLElement | null {
  for (const id of [spec.value, spec.valueCp, spec.row]) {
    const el = byId(doc, id);
    if (el && isElementVisible(doc, el)) return el;
  }
  return null;
}

function findEditableCutInput(doc: Document, spec: CutTargetSpec): HTMLInputElement | null {
  try {
    const valueEl = byId(doc, spec.value);
    const valueCp = byId(doc, spec.valueCp);
    const rowEl = byId(doc, spec.row);
    const popups = byId(doc, PRINTOS_IDS.popupsDiv);
    const groups: Array<Iterable<Element> | Array<Element | null>> = [
      [byId(doc, spec.input)],
      valueEl?.querySelectorAll('input') ?? [],
      valueCp?.querySelectorAll('input') ?? [],
      rowEl?.querySelectorAll('input') ?? [],
      doc.querySelectorAll(`input[id*="Finishing.${spec.key}"], [id*="Finishing.${spec.key}"] input`),
      popups?.querySelectorAll(`input[id*="${spec.key}"]`) ?? [],
      popups?.querySelectorAll('input') ?? [],
    ];
    for (const group of groups) {
      for (const candidate of group) {
        if (isEditableTextInput(candidate)) return candidate;
      }
    }
  } catch {
    // Ignore selector failures on an unexpected host DOM.
  }
  return null;
}

export async function applyCutToFinishTab(
  doc: Document,
  sheets: number,
  options: ApplyCutOptions = {},
): Promise<ApplyCutResult> {
  if (!Number.isInteger(sheets) || sheets < 0) {
    return { ok: false, reason: 'Количество листов CUT должно быть целым числом от 0.' };
  }
  const spec = options.useLeadIn ? CUT_TARGETS.leadIn : CUT_TARGETS.leadOut;
  const isCurrentJob = options.isCurrentJob ?? (() => true);
  const shouldAbort = () => !isCurrentJob();
  if (shouldAbort()) {
    return { ok: false, reason: 'Задание изменилось. Проверьте параметры.' };
  }
  if (!byId(doc, PRINTOS_IDS.finishAcc) && !byId(doc, PRINTOS_IDS.finishContainer)) {
    return { ok: false, reason: 'Вкладка «Отделка» недоступна в текущем задании.' };
  }

  const waitMs = Number.isFinite(options.timeoutMs)
    ? Math.max(0, options.timeoutMs ?? DEFAULT_WAIT_MS)
    : DEFAULT_WAIT_MS;
  const originalTab: MainTabId | null = getActiveMainTabId(doc);
  const viewport = saveViewportState(doc);

  try {
    if (getActiveMainTabId(doc) !== 'Finish_acc') activateMainTab(doc, 'Finish_acc');

    let populatedAt: number | null = null;
    const graceMs = Math.min(400, waitMs);
    const readiness = await waitForDomCondition(
      doc,
      () => {
        if (findCutTrigger(doc, spec)) return 'found' as const;
        const container = byId(doc, PRINTOS_IDS.finishContainer);
        if (container && isElementVisible(doc, container) && container.childElementCount > 0) {
          populatedAt ??= Date.now();
          if (Date.now() - populatedAt >= graceMs) return 'absent' as const;
        }
        return null;
      },
      {
        timeoutMs: waitMs,
        attributeFilter: FINISH_ATTRS,
        shouldAbort,
        onRetry: () => {
          if (getActiveMainTabId(doc) !== 'Finish_acc') activateMainTab(doc, 'Finish_acc');
        },
      },
    );

    if (shouldAbort()) return { ok: false, reason: 'Задание изменилось. Проверьте параметры.' };
    if (readiness === 'absent') {
      return { ok: false, reason: 'В текущем задании отсутствуют настройки CUT на вкладке «Отделка».' };
    }
    const trigger = findCutTrigger(doc, spec);
    if (!trigger) {
      return { ok: false, reason: 'Не удалось открыть вкладку «Отделка».' };
    }
    if (isCutTargetDisabled(doc, spec)) {
      return { ok: false, reason: 'В текущем задании изменение CUT недоступно.' };
    }

    let input = findEditableCutInput(doc, spec);
    const wasAlreadyOpen = Boolean(input);
    if (!input) {
      clickElementOnce(doc, trigger);
      input = findEditableCutInput(doc, spec);
      if (!input && waitMs > 0) {
        input = await waitForDomCondition(doc, () => findEditableCutInput(doc, spec), {
          timeoutMs: waitMs,
          attributeFilter: FINISH_ATTRS,
          shouldAbort,
        });
      }
    }
    if (shouldAbort()) return { ok: false, reason: 'Задание изменилось. Проверьте параметры.' };
    if (!input) {
      return { ok: false, reason: 'Не удалось открыть поле ввода листов на вкладке «Отделка».' };
    }

    if (!wasAlreadyOpen && waitMs >= 50) {
      await delay(60);
      input = findEditableCutInput(doc, spec) ?? input;
    }
    if (shouldAbort()) return { ok: false, reason: 'Задание изменилось. Проверьте параметры.' };

    const value = String(sheets);
    setNativeInputValue(doc, input, value);
    dispatchInputEvents(doc, input);
    try {
      input.blur();
    } catch {
      // Blur commits field edits in PrintOS.
    }

    if (waitMs >= 100) {
      await delay(80);
      const latest = findEditableCutInput(doc, spec) ?? input;
      if (isCurrentJob() && latest.isConnected && latest.value !== value) {
        setNativeInputValue(doc, latest, value);
        dispatchInputEvents(doc, latest);
        try {
          latest.blur();
        } catch {
          // Best-effort blur.
        }
      }
    }

    if (isCustomMaskVisible(doc) && waitMs >= 100) {
      await waitForDomCondition(doc, () => (!isCustomMaskVisible(doc) ? true : null), {
        timeoutMs: waitMs,
        attributeFilter: FINISH_ATTRS,
        shouldAbort,
      });
    }
    if (shouldAbort()) return { ok: false, reason: 'Задание изменилось. Проверьте параметры.' };

    return { ok: true, sheets, target: spec.target };
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof Error ? error.message : 'Не удалось обновить значение CUT.',
    };
  } finally {
    if (isCurrentJob()) {
      const targetTab = originalTab ?? 'General_acc';
      try {
        if (getActiveMainTabId(doc) !== targetTab) activateMainTab(doc, targetTab);
      } catch {
        // Restoring the active tab is best-effort only.
      }
      restoreViewportState(doc, viewport);
    }
  }
}
