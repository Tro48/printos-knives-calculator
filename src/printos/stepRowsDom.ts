import { isEditableTextInput } from './domActions';
import { PRINTOS_IDS, byId } from './selectors';

export interface ViewportState {
  scrollX: number;
  scrollY: number;
  activeElement: HTMLElement | null;
  shadowActiveElement: HTMLElement | null;
}

export function saveViewportState(doc: Document): ViewportState {
  const win = doc.defaultView;
  const activeElement = doc.activeElement instanceof HTMLElement ? doc.activeElement : null;
  const shadowActive = activeElement?.shadowRoot?.activeElement;
  return {
    scrollX: win?.scrollX ?? 0,
    scrollY: win?.scrollY ?? 0,
    activeElement,
    shadowActiveElement: shadowActive instanceof HTMLElement ? shadowActive : null,
  };
}

export function restoreViewportState(doc: Document, state: ViewportState): void {
  try {
    const win = doc.defaultView;
    if (win && (win.scrollX !== state.scrollX || win.scrollY !== state.scrollY)) {
      win.scrollTo(state.scrollX, state.scrollY);
    }
  } catch {
    // Ignore scroll restoration failures in synthetic documents.
  }
  try {
    const target = state.shadowActiveElement?.isConnected
      ? state.shadowActiveElement
      : state.activeElement?.isConnected &&
          !state.activeElement.closest(`#${PRINTOS_IDS.impositionContainer}`)
        ? state.activeElement
        : null;
    target?.focus({ preventScroll: true });
  } catch {
    // Focus restoration is best-effort only.
  }
}

export function isElementVisible(doc: Document, el: HTMLElement): boolean {
  let cur: HTMLElement | null = el;
  while (cur) {
    if (!cur.isConnected || cur.style.display === 'none' || cur.classList.contains('yui-hidden')) {
      return false;
    }
    cur = cur.parentElement;
  }
  try {
    const style = doc.defaultView?.getComputedStyle?.(el);
    if (style && (style.display === 'none' || style.visibility === 'hidden')) {
      return false;
    }
  } catch {
    // Ignore computed style failures in detached frames.
  }
  return true;
}

export function findEnabledColumnsValue(doc: Document): HTMLElement | null {
  const el = byId(doc, PRINTOS_IDS.stepColumnsValue);
  if (!el || !isElementVisible(doc, el)) return null;
  return el.classList.contains('control_value_enabled') ? el : null;
}

export function isCustomMaskVisible(doc: Document): boolean {
  const mask = byId(doc, 'custom_mask');
  return mask !== null && isElementVisible(doc, mask);
}

export function isAutoCheckboxDisabled(el: HTMLElement): boolean {
  if (el.tagName === 'INPUT') return (el as HTMLInputElement).disabled;
  return (
    el.classList.contains('check_box_disabled_selected') ||
    el.classList.contains('check_box_disabled_unselected') ||
    el.closest('.disabled') !== null
  );
}

export function isAutoCheckboxChecked(el: HTMLElement): boolean {
  if (el.tagName === 'INPUT') return (el as HTMLInputElement).checked;
  if (
    el.classList.contains('check_box_unselected') ||
    el.classList.contains('check_box_disabled_unselected')
  ) {
    return false;
  }
  return (
    el.getAttribute('value') === 'true' ||
    el.getAttribute('aria-checked') === 'true' ||
    el.classList.contains('check_box_selected')
  );
}

export function readAutoStepAndRepeatState(doc: Document): boolean | null {
  const checkbox = byId(doc, PRINTOS_IDS.autoStepAndRepeatCheckbox);
  return checkbox ? isAutoCheckboxChecked(checkbox) : null;
}

export function findAvailableStepRowsTarget(doc: Document): HTMLElement | null {
  const el = byId(doc, PRINTOS_IDS.stepRowsInput);
  if (!el || !isElementVisible(doc, el)) return null;
  if (el.tagName === 'INPUT') {
    return (el as HTMLInputElement).disabled ? null : el;
  }
  if (
    el.closest('.disabled') !== null ||
    el.classList.contains('disabled') ||
    el.classList.contains('is-disabled') ||
    el.classList.contains('control_value_disabled')
  ) {
    return null;
  }
  return el;
}

export function findEditableStepRowsInput(doc: Document): HTMLInputElement | null {
  try {
    const rowsEl = byId(doc, PRINTOS_IDS.stepRowsInput);
    const columnsRow = byId(doc, PRINTOS_IDS.stepColumnsRow);
    const popups = byId(doc, PRINTOS_IDS.popupsDiv);
    const groups: Array<Iterable<Element> | Array<Element | null>> = [
      [rowsEl],
      rowsEl?.querySelectorAll('input') ?? [],
      doc.querySelectorAll('input[id*="LnP_Step.Rows"], [id*="LnP_Step.Rows"] input'),
      columnsRow?.querySelectorAll('input[id*="Rows"]') ?? [],
      popups?.querySelectorAll('input[id*="Rows"], input[id*="LnP_Step"]') ?? [],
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
