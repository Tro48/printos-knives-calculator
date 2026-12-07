import { PRINTOS_IDS, byId } from './selectors';

function withHashClickGuard(
  doc: Document,
  target: HTMLElement,
  run: () => void,
): void {
  const anchor = target.closest('a');
  const shouldGuard = anchor?.getAttribute('href') === '#';
  const preventHashJump = (event: Event): void => {
    event.preventDefault();
  };

  if (shouldGuard) {
    doc.documentElement?.addEventListener('click', preventHashJump);
  }
  try {
    run();
  } finally {
    if (shouldGuard) {
      doc.documentElement?.removeEventListener('click', preventHashJump);
    }
  }
}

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

    const PointerEventCtor =
      doc.defaultView?.PointerEvent ??
      (typeof PointerEvent !== 'undefined' ? PointerEvent : null);
    const view = doc.defaultView ?? null;

    const dispatchPointer = (type: 'pointerdown' | 'pointerup'): void => {
      if (!PointerEventCtor) return;
      target.dispatchEvent(
        new PointerEventCtor(type, {
          bubbles: true,
          cancelable: true,
          composed: true,
          view,
          button: 0,
          buttons: type === 'pointerdown' ? 1 : 0,
          pointerId: 1,
          pointerType: 'mouse',
          isPrimary: true,
        }),
      );
    };

    const dispatchMouse = (type: 'mousedown' | 'mouseup' | 'click'): void => {
      target.dispatchEvent(
        new MouseEventCtor(type, {
          bubbles: true,
          cancelable: true,
          composed: true,
          view,
          button: 0,
          buttons: type === 'mousedown' ? 1 : 0,
          detail: 1,
        }),
      );
    };

    withHashClickGuard(doc, target, () => {
      dispatchPointer('pointerdown');
      dispatchMouse('mousedown');
      dispatchPointer('pointerup');
      dispatchMouse('mouseup');
      dispatchMouse('click');
    });
    return true;
  } catch {
    return false;
  }
}

export function triggerNativeClick(
  doc: Document,
  target: HTMLElement,
): boolean {
  try {
    withHashClickGuard(doc, target, () => {
      target.click();
    });
    return true;
  } catch {
    return false;
  }
}

const NON_TEXT_INPUT_TYPES = new Set([
  'hidden',
  'radio',
  'checkbox',
  'button',
  'submit',
  'reset',
  'file',
  'image',
]);

function isEditableQuantityInput(
  element: Element | null,
): element is HTMLInputElement {
  if (!element || element.tagName !== 'INPUT') {
    return false;
  }
  const input = element as HTMLInputElement;
  const type = (input.type || 'text').toLowerCase();
  if (input.disabled || input.readOnly || NON_TEXT_INPUT_TYPES.has(type)) {
    return false;
  }
  return input.style.display !== 'none' && input.closest('.yui-hidden') === null;
}

export function findEditableQuantityInput(
  doc: Document,
): HTMLInputElement | null {
  try {
    const quantityBody = byId(doc, PRINTOS_IDS.quantityBlockBody);
    const byLengthValue = byId(doc, PRINTOS_IDS.isPrintByLengthValue);

    const groups: Array<Iterable<Element> | Array<Element | null>> = [
      [byId(doc, PRINTOS_IDS.defaultCopiesInput)],
      doc.querySelectorAll('input[id*="DefaultCopies"]'),
      doc.querySelectorAll('[id*="DefaultCopies"] input'),
      byLengthValue?.querySelectorAll('input') ?? [],
      quantityBody?.querySelectorAll('input') ?? [],
    ];

    for (const group of groups) {
      for (const candidate of group) {
        if (isEditableQuantityInput(candidate)) {
          return candidate;
        }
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
      const target = doc.body ?? byId(doc, PRINTOS_IDS.quantityBlockBody);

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

  try {
    input.focus();
  } catch {
    // Focus is best-effort in detached or synthetic documents.
  }

  if (EventCtor) {
    input.dispatchEvent(new EventCtor('input', { bubbles: true }));
    input.dispatchEvent(new EventCtor('change', { bubbles: true }));
  }

  if (KeyboardEventCtor) {
    input.dispatchEvent(
      new KeyboardEventCtor('keydown', {
        key: 'Enter',
        code: 'Enter',
        keyCode: 13,
        which: 13,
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
