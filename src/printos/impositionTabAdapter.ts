import type { PrintOsJobSnapshot } from '../shared/types/calculator';
import { dispatchPointerSequence, triggerNativeClick } from './domActions';
import {
  activateMainTab,
  getActiveMainTabId,
  type MainTabId,
} from './generalTabAdapter';
import { parsePositiveInteger, parseRepeatLengthMm, parseRowsPerCopy } from './parsers';
import { PRINTOS_IDS, byId } from './selectors';
import {
  isAutoCheckboxChecked,
  isAutoCheckboxDisabled,
  isElementVisible,
  readAutoStepAndRepeatState,
} from './stepRowsDom';

export type ImpositionSnapshot = Pick<
  PrintOsJobSnapshot,
  'rowsPerCopy' | 'repeatLengthMm' | 'impositionLoaded'
>;

function resolvePreviewUrl(doc: Document, raw: string): string {
  if (doc.baseURI && doc.baseURI !== 'about:blank' && !/^(?:https?:|data:|blob:)/i.test(raw)) {
    try {
      return new URL(raw, doc.baseURI).href;
    } catch {
      return raw;
    }
  }
  return raw;
}

function isThumbnailFalseUrl(url: string): boolean {
  return /(?:^|[?&])thumbnail=false(?:&|$)/i.test(url);
}

export function readImpositionPreviewUrl(doc: Document): string | null {
  try {
    const toggle = byId(doc, PRINTOS_IDS.showThumbnailsCheckbox);
    if (toggle && !isAutoCheckboxChecked(toggle)) {
      return null;
    }
    const el = byId(doc, PRINTOS_IDS.previewImg);
    if (!el) return null;
    const raw = el.getAttribute('src')?.trim();
    const img = el as HTMLImageElement;
    const resolved =
      raw && raw !== 'about:blank'
        ? resolvePreviewUrl(doc, raw)
        : (img.currentSrc || img.src || '').trim();
    if (!resolved || resolved === 'about:blank') return null;
    if (toggle && isThumbnailFalseUrl(resolved)) return null;
    return resolved;
  } catch {
    return null;
  }
}

function activateShowThumbnails(doc: Document): boolean {
  const toggle = byId(doc, PRINTOS_IDS.showThumbnailsCheckbox);
  if (!toggle || isAutoCheckboxChecked(toggle) || isAutoCheckboxDisabled(toggle)) {
    return false;
  }
  if (!dispatchPointerSequence(doc, toggle)) {
    triggerNativeClick(doc, toggle);
  }
  return true;
}

function readText(doc: Document, id: string): string | null {
  const text = byId(doc, id)?.textContent?.trim();
  return text ? text : null;
}

function readStepRowsValue(doc: Document): number | null {
  const el = byId(doc, PRINTOS_IDS.stepRowsInput);
  if (!el) {
    return null;
  }
  if (el.tagName === 'INPUT') {
    const input = el as HTMLInputElement;
    return input.disabled ? null : parsePositiveInteger(input.value);
  }
  if (el.closest('.disabled') !== null) {
    return null;
  }
  const nested = el.querySelector('input');
  if (nested && !nested.disabled) {
    return parsePositiveInteger(nested.value);
  }
  return parsePositiveInteger(el.textContent);
}

export function readImpositionSnapshot(doc: Document): ImpositionSnapshot {
  try {
    const rowsPerCopy =
      readStepRowsValue(doc) ??
      parseRowsPerCopy(readText(doc, PRINTOS_IDS.stepColumnsValue));
    const repeatLengthMm = parseRepeatLengthMm(
      readText(doc, PRINTOS_IDS.actualRepeatAreaWidthValue),
    );

    return {
      rowsPerCopy,
      repeatLengthMm,
      impositionLoaded: rowsPerCopy !== null && repeatLengthMm !== null,
    };
  } catch {
    return {
      rowsPerCopy: null,
      repeatLengthMm: null,
      impositionLoaded: false,
    };
  }
}

function isImpositionLoaded(snapshot: ImpositionSnapshot): boolean {
  return snapshot.rowsPerCopy !== null && snapshot.repeatLengthMm !== null;
}

const THUMBNAIL_WAIT_MS = 6000;

function waitForImpositionSnapshot(
  doc: Document,
  timeoutMs: number,
  onRetryTab?: () => void,
): Promise<ImpositionSnapshot> {
  return new Promise((resolve) => {
    let settled = false;
    let lastThumbClickAt = 0;
    let loadedAt: number | null = null;
    let observer: MutationObserver | null = null;
    let pollId: ReturnType<typeof setInterval> | null = null;
    let retryId: ReturnType<typeof setTimeout> | null = null;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const cleanup = (): void => {
      observer?.disconnect();
      observer = null;
      if (pollId !== null) {
        clearInterval(pollId);
        pollId = null;
      }
      if (retryId !== null) {
        clearTimeout(retryId);
        retryId = null;
      }
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
    };

    const finish = (snapshot: ImpositionSnapshot): void => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      resolve(snapshot);
    };

    const check = (): void => {
      const toggle = byId(doc, PRINTOS_IDS.showThumbnailsCheckbox);
      if (
        toggle &&
        (getActiveMainTabId(doc) === 'Imposition_acc' || isElementVisible(doc, toggle)) &&
        !isAutoCheckboxChecked(toggle) &&
        !isAutoCheckboxDisabled(toggle)
      ) {
        const now = Date.now();
        if (lastThumbClickAt === 0 || now - lastThumbClickAt >= 350) {
          if (activateShowThumbnails(doc)) {
            lastThumbClickAt = now;
          }
        }
      }
      const snapshot = readImpositionSnapshot(doc);
      if (!isImpositionLoaded(snapshot)) {
        return;
      }
      if (!toggle || isAutoCheckboxDisabled(toggle) || readImpositionPreviewUrl(doc) !== null) {
        finish(snapshot);
        return;
      }
      loadedAt ??= Date.now();
      if (Date.now() - loadedAt >= THUMBNAIL_WAIT_MS) {
        finish(snapshot);
      }
    };

    try {
      const ObserverCtor =
        doc.defaultView?.MutationObserver ??
        (typeof MutationObserver !== 'undefined' ? MutationObserver : null);
      const target =
        byId(doc, PRINTOS_IDS.jobPropertiesView) ?? doc.body ?? null;

      if (ObserverCtor && target) {
        observer = new ObserverCtor(check);
        observer.observe(target, {
          attributes: true,
          attributeFilter: ['style', 'class', 'src', 'value'],
          characterData: true,
          childList: true,
          subtree: true,
        });
      }
    } catch {
      // MutationObserver is an optimisation; polling still covers the wait.
    }

    pollId = setInterval(check, 50);
    if (onRetryTab && timeoutMs >= 300) {
      retryId = setTimeout(() => {
        if (!settled) {
          onRetryTab();
        }
      }, 250);
    }
    timeoutId = setTimeout(() => finish(readImpositionSnapshot(doc)), timeoutMs);
    check();
  });
}

export interface ImpositionDetails {
  snapshot: ImpositionSnapshot;
  autoStepAndRepeat: boolean | null;
  previewImageUrl: string | null;
}

export async function readImpositionDetailsWithTabSwitch(
  doc: Document,
  timeoutMs = 8000,
): Promise<ImpositionDetails> {
  let originalTab: MainTabId | null = null;

  try {
    const initialSnapshot = readImpositionSnapshot(doc);
    const hasToggle = byId(doc, PRINTOS_IDS.showThumbnailsCheckbox) !== null;
    const initialPreview = readImpositionPreviewUrl(doc);
    if (initialSnapshot.impositionLoaded && (!hasToggle || initialPreview !== null)) {
      return {
        snapshot: initialSnapshot,
        autoStepAndRepeat: readAutoStepAndRepeatState(doc),
        previewImageUrl: initialPreview,
      };
    }

    originalTab = getActiveMainTabId(doc);
    if (originalTab !== 'Imposition_acc') {
      activateMainTab(doc, 'Imposition_acc');
    }

    const waitMs = Number.isFinite(timeoutMs) ? Math.max(0, timeoutMs) : 8000;
    const snapshot = await waitForImpositionSnapshot(doc, waitMs, () => {
      if (getActiveMainTabId(doc) !== 'Imposition_acc') {
        activateMainTab(doc, 'Imposition_acc');
      }
    });
    return {
      snapshot,
      autoStepAndRepeat: readAutoStepAndRepeatState(doc),
      previewImageUrl: readImpositionPreviewUrl(doc),
    };
  } catch {
    return {
      snapshot: readImpositionSnapshot(doc),
      autoStepAndRepeat: readAutoStepAndRepeatState(doc),
      previewImageUrl: readImpositionPreviewUrl(doc),
    };
  } finally {
    if (originalTab && originalTab !== 'Imposition_acc') {
      try {
        activateMainTab(doc, originalTab);
      } catch {
        // Restoring the tab is best-effort only.
      }
    }
  }
}

export async function readImpositionWithTabSwitch(
  doc: Document,
  timeoutMs = 5000,
): Promise<ImpositionSnapshot> {
  return (await readImpositionDetailsWithTabSwitch(doc, timeoutMs)).snapshot;
}
