import type { PrintOsJobSnapshot } from '../shared/types/calculator';
import { isJobPropertiesVisible, readGeneralTabSnapshot } from './generalTabAdapter';
import { readImpositionPreviewUrl, readImpositionSnapshot } from './impositionTabAdapter';
import { PRINTOS_IDS, byId } from './selectors';

export interface PrintOsObservation {
  visible: boolean;
  snapshot: PrintOsJobSnapshot;
}

export function readFullJobSnapshot(doc: Document): PrintOsJobSnapshot {
  try {
    const general = readGeneralTabSnapshot(doc);
    const imposition = readImpositionSnapshot(doc);
    const previewImageUrl = readImpositionPreviewUrl(doc);

    return {
      ...general,
      ...imposition,
      previewImageUrl,
    };
  } catch {
    return {
      jobName: null,
      currentCopies: null,
      currentMeters: null,
      rowsPerCopy: null,
      repeatLengthMm: null,
      impositionLoaded: false,
      previewImageUrl: null,
    };
  }
}

function readObservation(doc: Document): PrintOsObservation {
  return {
    visible: isJobPropertiesVisible(doc),
    snapshot: readFullJobSnapshot(doc),
  };
}

export function observePrintOsJob(
  doc: Document,
  onUpdate: (obs: PrintOsObservation) => void,
  debounceMs = 150,
): () => void {
  let closed = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let observer: MutationObserver | null = null;

  const waitMs = Number.isFinite(debounceMs) ? Math.max(0, debounceMs) : 150;

  const emit = (): void => {
    if (closed) {
      return;
    }

    try {
      onUpdate(readObservation(doc));
    } catch {
      // A subscriber error must never affect the host page.
    }
  };

  const schedule = (): void => {
    if (closed) {
      return;
    }

    try {
      if (timer !== null) {
        clearTimeout(timer);
      }
      timer = setTimeout(() => {
        timer = null;
        emit();
      }, waitMs);
    } catch {
      // Ignore scheduling failures instead of disrupting PrintOS.
    }
  };

  const disconnect = (): void => {
    if (closed) {
      return;
    }
    closed = true;

    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }

    try {
      observer?.disconnect();
    } catch {
      // Best-effort cleanup.
    }
    observer = null;
  };

  try {
    const ObserverCtor =
      doc.defaultView?.MutationObserver ??
      (typeof MutationObserver !== 'undefined' ? MutationObserver : null);

    if (ObserverCtor) {
      let view = byId(doc, PRINTOS_IDS.jobPropertiesView);
      const options: MutationObserverInit = {
        attributes: true,
        attributeFilter: ['style', 'class', 'src', 'value'],
        characterData: true,
        childList: true,
        subtree: true,
      };

      if (doc.documentElement) {
        // PrintOS may remove the whole card, then create a new one for the next job.
        observer = new ObserverCtor((records) => {
          const current = byId(doc, PRINTOS_IDS.jobPropertiesView);
          if (current !== view || (current && records.some(({ target, type }) =>
            current.contains(target) || (type === 'attributes' && target.contains(current))))) {
            schedule();
          }
          view = current;
        });
        observer.observe(doc.documentElement, options);
      }
    }
  } catch {
    // Observation is optional; the initial snapshot is still delivered.
  }

  emit();
  return disconnect;
}
