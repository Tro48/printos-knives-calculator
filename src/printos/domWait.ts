import { PRINTOS_IDS, byId } from './selectors';

export interface WaitDomOptions {
  timeoutMs: number;
  attributeFilter?: string[];
  onRetry?: () => void;
  shouldAbort?: () => boolean;
}

/**
 * Observes PrintOS DOM mutations and polls every 50ms until `read()` returns a non-null value.
 */
export function waitForDomCondition<T>(
  doc: Document,
  read: () => T | null,
  options: WaitDomOptions,
): Promise<T | null> {
  const { timeoutMs, attributeFilter, onRetry, shouldAbort } = options;
  const waitMs = Number.isFinite(timeoutMs) ? Math.max(0, timeoutMs) : 0;

  return new Promise((resolve) => {
    let settled = false;
    let observer: MutationObserver | null = null;
    let pollId: ReturnType<typeof setInterval> | null = null;
    let retryId: ReturnType<typeof setTimeout> | null = null;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const cleanup = (): void => {
      observer?.disconnect();
      observer = null;
      if (pollId !== null) clearInterval(pollId);
      if (retryId !== null) clearTimeout(retryId);
      if (timeoutId !== null) clearTimeout(timeoutId);
    };

    const finish = (value: T | null): void => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(value);
    };

    const check = (): void => {
      if (shouldAbort?.()) {
        finish(null);
        return;
      }
      const value = read();
      if (value !== null) finish(value);
    };

    try {
      const ObserverCtor =
        doc.defaultView?.MutationObserver ??
        (typeof MutationObserver !== 'undefined' ? MutationObserver : null);
      const target =
        doc.body ?? doc.documentElement ?? byId(doc, PRINTOS_IDS.jobPropertiesView) ?? null;
      if (ObserverCtor && target) {
        observer = new ObserverCtor(check);
        observer.observe(target, {
          attributes: true,
          attributeFilter: attributeFilter ?? ['style', 'class'],
          characterData: true,
          childList: true,
          subtree: true,
        });
      }
    } catch {
      // Polling still covers the wait if MutationObserver fails.
    }

    pollId = setInterval(check, 50);
    if (onRetry && waitMs >= 200) {
      retryId = setTimeout(() => {
        if (!settled && !shouldAbort?.()) onRetry();
      }, Math.min(250, Math.floor(waitMs / 2)));
    }
    timeoutId = setTimeout(() => finish(shouldAbort?.() ? null : read()), waitMs);
    check();
  });
}
