import { PRINTOS_IDS, byId } from './selectors';

export function dispatchPointerSequence(
  doc: Document,
  target: HTMLElement,
): boolean {
  try {
    const MouseEventCtor =
      doc.defaultView?.MouseEvent ??
      (typeof MouseEvent !== 'undefined' ? MouseEvent : null);
    if (!MouseEventCtor) {
      return false;
    }

    for (const type of ['mousedown', 'mouseup', 'click'] as const) {
      target.dispatchEvent(
        new MouseEventCtor(type, {
          bubbles: true,
          cancelable: true,
          view: doc.defaultView ?? null,
          button: 0,
        }),
      );
    }
    return true;
  } catch {
    return false;
  }
}

export function findEditableQuantityInput(
  doc: Document,
): HTMLInputElement | null {
  try {
    const quantityBody = byId(doc, PRINTOS_IDS.quantityBlockBody);
    const byLengthValue = byId(doc, PRINTOS_IDS.isPrintByLengthValue);

    const candidates: Array<HTMLInputElement | null> = [
      quantityBody?.querySelector<HTMLInputElement>('input:not([disabled])') ??
        null,
      byLengthValue?.querySelector<HTMLInputElement>(
        'input:not([disabled])',
      ) ?? null,
      doc.querySelector<HTMLInputElement>(
        '[id*="DefaultCopies"] input:not([disabled])',
      ),
      doc.querySelector<HTMLInputElement>(
        'input[id*="DefaultCopies"]:not([disabled])',
      ),
    ];

    for (const candidate of candidates) {
      if (candidate && !candidate.disabled) {
        return candidate;
      }
    }
  } catch {
    // Ignore selector failures on an unexpected host DOM.
  }

  return null;
}

export function waitForQuantityInput(
  doc: Document,
  timeoutMs: number,
): Promise<HTMLInputElement | null> {
  return new Promise((resolve) => {
    let settled = false;
    let observer: MutationObserver | null = null;
    let pollId: ReturnType<typeof setInterval> | null = null;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;

    const cleanup = (): void => {
      observer?.disconnect();
      observer = null;
      if (pollId !== null) {
        clearInterval(pollId);
        pollId = null;
      }
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }
    };

    const finish = (input: HTMLInputElement | null): void => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      resolve(input);
    };

    const check = (): void => {
      const input = findEditableQuantityInput(doc);
      if (input) {
        finish(input);
      }
    };

    try {
      const ObserverCtor =
        doc.defaultView?.MutationObserver ??
        (typeof MutationObserver !== 'undefined' ? MutationObserver : null);
      const target = byId(doc, PRINTOS_IDS.quantityBlockBody) ?? doc.body;

      if (ObserverCtor && target) {
        observer = new ObserverCtor(check);
        observer.observe(target, {
          attributes: true,
          attributeFilter: ['disabled', 'style', 'class'],
          childList: true,
          subtree: true,
        });
      }
    } catch {
      // MutationObserver is an optimisation; polling still covers the wait.
    }

    pollId = setInterval(check, 50);
    timeoutId = setTimeout(
      () => finish(findEditableQuantityInput(doc)),
      timeoutMs,
    );
    check();
  });
}

export function setNativeInputValue(
  doc: Document,
  input: HTMLInputElement,
  value: string,
): void {
  const InputCtor =
    doc.defaultView?.HTMLInputElement ??
    (typeof HTMLInputElement !== 'undefined' ? HTMLInputElement : null);
  const setter = InputCtor
    ? Object.getOwnPropertyDescriptor(InputCtor.prototype, 'value')?.set
    : undefined;

  if (setter) {
    setter.call(input, value);
  } else {
    input.value = value;
  }
}

export function dispatchInputEvents(
  doc: Document,
  input: HTMLInputElement,
): void {
  const EventCtor =
    doc.defaultView?.Event ??
    (typeof Event !== 'undefined' ? Event : null);
  const KeyboardEventCtor =
    doc.defaultView?.KeyboardEvent ??
    (typeof KeyboardEvent !== 'undefined' ? KeyboardEvent : null);
  const FocusEventCtor =
    doc.defaultView?.FocusEvent ??
    (typeof FocusEvent !== 'undefined' ? FocusEvent : null);

  if (EventCtor) {
    input.dispatchEvent(new EventCtor('input', { bubbles: true }));
    input.dispatchEvent(new EventCtor('change', { bubbles: true }));
  }

  if (KeyboardEventCtor) {
    input.dispatchEvent(
      new KeyboardEventCtor('keydown', {
        key: 'Enter',
        code: 'Enter',
        bubbles: true,
        cancelable: true,
      }),
    );
  }

  if (FocusEventCtor) {
    input.dispatchEvent(new FocusEventCtor('blur', { bubbles: false }));
  } else if (EventCtor) {
    input.dispatchEvent(new EventCtor('blur', { bubbles: false }));
  }
}
