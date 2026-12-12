import {
  dispatchPointerSequence,
  isEditableTextInput,
  triggerNativeClick,
} from './domActions';
import { PRINTOS_IDS, byId } from './selectors';
import { isElementVisible } from './stepRowsDom';

export interface CutTargetSpec {
  target: 'leadIn' | 'leadOut';
  row: string;
  valueCp: string;
  checkbox: string;
  value: string;
  input: string;
  key: 'LeadIn' | 'LeadOut';
}

export const CUT_TARGETS: Record<'leadIn' | 'leadOut', CutTargetSpec> = {
  leadIn: {
    target: 'leadIn',
    row: PRINTOS_IDS.finishLeadInSheetsRow,
    valueCp: PRINTOS_IDS.finishLeadInSheetsValueCp,
    checkbox: PRINTOS_IDS.finishLeadInSheetsCheckbox,
    value: PRINTOS_IDS.finishLeadInSheetsValue,
    input: PRINTOS_IDS.finishLeadInSheetsInput,
    key: 'LeadIn',
  },
  leadOut: {
    target: 'leadOut',
    row: PRINTOS_IDS.finishLeadOutSheetsRow,
    valueCp: PRINTOS_IDS.finishLeadOutSheetsValueCp,
    checkbox: PRINTOS_IDS.finishLeadOutSheetsCheckbox,
    value: PRINTOS_IDS.finishLeadOutSheetsValue,
    input: PRINTOS_IDS.finishLeadOutSheetsInput,
    key: 'LeadOut',
  },
};

export function clickFinishElementOnce(doc: Document, target: HTMLElement): void {
  if (!dispatchPointerSequence(doc, target)) {
    triggerNativeClick(doc, target);
  }
}

export function isCutTargetDisabled(doc: Document, spec: CutTargetSpec): boolean {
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

export function findCutTrigger(doc: Document, spec: CutTargetSpec): HTMLElement | null {
  for (const id of [spec.value, spec.valueCp, spec.row]) {
    const el = byId(doc, id);
    if (el && isElementVisible(doc, el)) return el;
  }
  return null;
}

export function findEditableCutInput(doc: Document, spec: CutTargetSpec): HTMLInputElement | null {
  try {
    const valueEl = byId(doc, spec.value);
    const valueCp = byId(doc, spec.valueCp);
    const rowEl = byId(doc, spec.row);
    const popups = byId(doc, PRINTOS_IDS.popupsDiv);
    const groups: Array<Iterable<Element> | Array<Element | null>> = [
      valueEl?.querySelectorAll('input') ?? [],
      [byId(doc, spec.input)],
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
