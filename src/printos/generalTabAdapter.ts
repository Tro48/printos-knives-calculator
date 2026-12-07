import type { PrintOsJobSnapshot } from '../shared/types/calculator';
import {
  dispatchInputEvents,
  dispatchPointerSequence,
  findEditableQuantityInput,
  setNativeInputValue,
  triggerNativeClick,
  waitForQuantityInput,
} from './domActions';
import { parseCopiesText, parseMetersText } from './parsers';
import { PRINTOS_IDS, byId } from './selectors';

const KNOWN_MAIN_TABS = [
  'General_acc',
  'Prepress_acc',
  'Color_acc',
  'Imposition_acc',
  'Print_acc',
  'Finish_acc',
  'Log_acc',
] as const;

export type MainTabId = (typeof KNOWN_MAIN_TABS)[number] | (string & {});

const TAB_CONTAINER_IDS: Record<string, string> = {
  General_acc: PRINTOS_IDS.generalContainer,
  Imposition_acc: PRINTOS_IDS.impositionContainer,
  Finish_acc: PRINTOS_IDS.finishContainer,
};

function readText(doc: Document, id: string): string | null {
  const text = byId(doc, id)?.textContent?.trim();
  return text ? text : null;
}

function isHiddenByYui(element: HTMLElement): boolean {
  return element.closest('.yui-hidden') !== null;
}

export function isJobPropertiesVisible(doc: Document): boolean {
  try {
    const view = byId(doc, PRINTOS_IDS.jobPropertiesView);
    if (!view) {
      return false;
    }

    const inlineDisplay = view.style.display;
    if (inlineDisplay === 'none') {
      return false;
    }

    let computedDisplay = '';
    try {
      const getStyle = doc.defaultView
        ? doc.defaultView.getComputedStyle.bind(doc.defaultView)
        : typeof getComputedStyle === 'function'
          ? getComputedStyle
          : null;
      computedDisplay = getStyle ? getStyle(view).display : '';
    } catch {
      computedDisplay = '';
    }

    if (computedDisplay === 'none') {
      return false;
    }

    return inlineDisplay === 'block' || computedDisplay === 'block';
  } catch {
    return false;
  }
}

function getTabContainer(doc: Document, tabId: MainTabId): HTMLElement | null {
  return byId(doc, TAB_CONTAINER_IDS[tabId] ?? `${tabId}_container`);
}

function isMainTabSelected(doc: Document, tabId: MainTabId): boolean {
  return byId(doc, tabId)?.closest('li')?.classList.contains('selected') ?? false;
}

export function getActiveMainTabId(doc: Document): MainTabId | null {
  try {
    for (const tabId of KNOWN_MAIN_TABS) {
      if (isMainTabSelected(doc, tabId)) {
        return tabId;
      }
    }

    const selected = byId(doc, PRINTOS_IDS.jobPropertiesView)?.querySelector<HTMLElement>(
      '.yui-nav li.selected [id$="_acc"]',
    );
    if (selected?.id) {
      return selected.id;
    }

    for (const tabId of KNOWN_MAIN_TABS) {
      const container = getTabContainer(doc, tabId);
      if (container && !isHiddenByYui(container)) {
        return tabId;
      }
    }
  } catch {
    // A malformed host DOM must never break the page.
  }

  return null;
}

export function activateMainTab(doc: Document, tabId: MainTabId): boolean {
  try {
    const button = byId(doc, tabId);
    if (!button) {
      return false;
    }

    const container = getTabContainer(doc, tabId);
    const wasHidden = container !== null && isHiddenByYui(container);
    const isActivated = (): boolean =>
      isMainTabSelected(doc, tabId) ||
      (wasHidden && container !== null && !isHiddenByYui(container));

    const dispatched = dispatchPointerSequence(doc, button);
    if (isActivated()) {
      return true;
    }

    const anchor = button.closest('a');
    if (anchor) {
      dispatchPointerSequence(doc, anchor);
      if (isActivated()) {
        return true;
      }
      triggerNativeClick(doc, anchor);
      return dispatched || isActivated();
    }

    triggerNativeClick(doc, button);
    return dispatched || isActivated();
  } catch {
    return false;
  }
}

export function readGeneralTabSnapshot(
  doc: Document,
): Pick<PrintOsJobSnapshot, 'jobName' | 'currentCopies' | 'currentMeters'> {
  const jobName =
    readText(doc, PRINTOS_IDS.jobProbTitle) ??
    readText(doc, PRINTOS_IDS.jobNameValue);

  const quantityRowText = readText(doc, PRINTOS_IDS.isPrintByLengthRow);
  const openCopiesInput = findEditableQuantityInput(doc);
  const openCopies = openCopiesInput ? parseCopiesText(openCopiesInput.value) : null;
  const copiesText =
    readText(doc, PRINTOS_IDS.defaultCopiesStringValue) ??
    readText(doc, PRINTOS_IDS.isPrintByLengthValue) ??
    quantityRowText;
  const metersText =
    readText(doc, PRINTOS_IDS.totalLengthStringValue) ?? quantityRowText;

  return {
    jobName,
    currentCopies: openCopies ?? parseCopiesText(copiesText),
    currentMeters: parseMetersText(metersText),
  };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function applyCopiesToGeneralTab(
  doc: Document,
  copies: number,
  timeoutMs = 1500,
  isCurrentJob: () => boolean = () => true,
): Promise<{ ok: boolean; reason?: string }> {
  try {
    if (!Number.isInteger(copies) || copies < 1) {
      return {
        ok: false,
        reason: 'Количество копий должно быть целым числом не меньше 1.',
      };
    }

    if (!isCurrentJob()) return { ok: false, reason: 'Задание изменилось. Проверьте тираж.' };
    if (getActiveMainTabId(doc) !== 'General_acc') {
      activateMainTab(doc, 'General_acc');
    }

    let input = findEditableQuantityInput(doc);
    const wasAlreadyOpen = Boolean(input);
    const waitMs = Number.isFinite(timeoutMs) ? Math.max(0, timeoutMs) : 1500;

    if (!input) {
      const triggerIds = [
        PRINTOS_IDS.defaultCopiesStringValue,
        PRINTOS_IDS.isPrintByLengthValue,
        PRINTOS_IDS.isPrintByLengthRow,
      ];
      const primaryTrigger = triggerIds
        .map((id) => byId(doc, id))
        .find((el): el is HTMLElement => el !== null);

      if (primaryTrigger) {
        dispatchPointerSequence(doc, primaryTrigger);
        input = findEditableQuantityInput(doc);
        if (!input && waitMs > 0) {
          input = await waitForQuantityInput(doc, Math.min(waitMs, 250));
        }
        if (!input) {
          triggerNativeClick(doc, primaryTrigger);
          input = findEditableQuantityInput(doc);
        }
      }

      for (const triggerId of triggerIds) {
        if (input) break;
        const trigger = byId(doc, triggerId);
        if (!trigger || trigger === primaryTrigger || (primaryTrigger && trigger.contains(primaryTrigger))) {
          continue;
        }
        dispatchPointerSequence(doc, trigger);
        input = findEditableQuantityInput(doc);
      }
    }

    if (!input && waitMs > 0) {
      input = await waitForQuantityInput(doc, waitMs);
    }

    if (!input) {
      return {
        ok: false,
        reason: 'Не удалось найти редактируемое поле количества копий.',
      };
    }

    if (!wasAlreadyOpen && waitMs >= 50) {
      // Allow PrintOS's post-click initialization (e.g. setting initial value) to settle.
      await delay(60);
      input = findEditableQuantityInput(doc) ?? input;
    }

    if (!isCurrentJob()) return { ok: false, reason: 'Задание изменилось. Проверьте тираж.' };
    const value = String(copies);
    setNativeInputValue(doc, input, value);
    dispatchInputEvents(doc, input);

    if (!wasAlreadyOpen && waitMs >= 100) {
      await delay(80);
      const latestInput = findEditableQuantityInput(doc) ?? input;
      if (isCurrentJob() && latestInput.isConnected && latestInput.value !== value) {
        setNativeInputValue(doc, latestInput, value);
        dispatchInputEvents(doc, latestInput);
      }
    }

    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      reason:
        error instanceof Error
          ? error.message
          : 'Не удалось применить количество копий.',
    };
  }
}
