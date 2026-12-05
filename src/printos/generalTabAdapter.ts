import type { PrintOsJobSnapshot } from '../shared/types/calculator';
import {
  dispatchInputEvents,
  dispatchPointerSequence,
  findEditableQuantityInput,
  setNativeInputValue,
  waitForQuantityInput,
} from './domActions';
import { parseCopiesText, parseMetersText } from './parsers';
import { PRINTOS_IDS, byId } from './selectors';

export type MainTabId = 'General_acc' | 'Imposition_acc' | 'Finish_acc';

const MAIN_TABS: readonly MainTabId[] = [
  'General_acc',
  'Imposition_acc',
  'Finish_acc',
];

const TAB_CONTAINER_IDS: Record<MainTabId, string> = {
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

export function getActiveMainTabId(doc: Document): MainTabId | null {
  try {
    for (const tabId of MAIN_TABS) {
      const tab = byId(doc, tabId);
      const listItem = tab?.closest('li');
      if (listItem?.classList.contains('selected')) {
        return tabId;
      }
    }

    for (const tabId of MAIN_TABS) {
      const container = byId(doc, TAB_CONTAINER_IDS[tabId]);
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

    return dispatchPointerSequence(doc, button);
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
  const copiesText =
    readText(doc, PRINTOS_IDS.defaultCopiesStringValue) ??
    readText(doc, PRINTOS_IDS.isPrintByLengthValue) ??
    quantityRowText;
  const metersText =
    readText(doc, PRINTOS_IDS.totalLengthStringValue) ?? quantityRowText;

  return {
    jobName,
    currentCopies: parseCopiesText(copiesText),
    currentMeters: parseMetersText(metersText),
  };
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

    if (!input) {
      const triggers = [
        PRINTOS_IDS.defaultCopiesStringValue,
        PRINTOS_IDS.isPrintByLengthValue,
        PRINTOS_IDS.isPrintByLengthRow,
      ];

      for (const triggerId of triggers) {
        const trigger = byId(doc, triggerId);
        if (trigger) {
          dispatchPointerSequence(doc, trigger);
        }

        input = findEditableQuantityInput(doc);
        if (input) {
          break;
        }
      }
    }

    if (!input) {
      const waitMs = Number.isFinite(timeoutMs) ? Math.max(0, timeoutMs) : 1500;
      input = await waitForQuantityInput(doc, waitMs);
    }

    if (!input) {
      return {
        ok: false,
        reason: 'Не удалось найти редактируемое поле количества копий.',
      };
    }

    if (!isCurrentJob()) return { ok: false, reason: 'Задание изменилось. Проверьте тираж.' };
    setNativeInputValue(doc, input, String(copies));
    dispatchInputEvents(doc, input);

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
