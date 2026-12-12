import { afterEach, describe, expect, it } from 'vitest';
import { applyCutToFinishTab, readFinishTabSnapshot } from '../src/printos/finishTabAdapter';
import { getActiveMainTabId } from '../src/printos/generalTabAdapter';

function createFrameDocument(): Document {
  const frame = document.createElement('iframe');
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  if (!doc) throw new Error('iframe document is unavailable');
  doc.documentElement.innerHTML = '<head></head><body></body>';
  return doc;
}

function buildFinishTabs(doc: Document, initialTab = 'General_acc'): void {
  const tabs = ['General_acc', 'Imposition_acc', 'Finish_acc'] as const;
  doc.documentElement.innerHTML = `<body><div id="job_properties_view" style="display: block;">
    <ul class="yui-nav">
      ${tabs.map((id) => `<li class="${id === initialTab ? 'selected' : ''}"><a href="#"><div id="${id}">${id}</div></a></li>`).join('')}
    </ul>
    <div class="yui-content">
      ${tabs.map((id) => `<div class="${id === initialTab ? '' : 'yui-hidden'}"><div id="${id}_container"></div></div>`).join('')}
    </div>
    <div id="popups_div"></div>
  </div></body>`;

  for (const id of tabs) {
    doc.getElementById(id)!.closest('a')!.addEventListener('click', (event) => {
      event.preventDefault();
      for (const tabId of tabs) {
        doc.getElementById(tabId)!.closest('li')!.classList.toggle('selected', tabId === id);
        doc.getElementById(`${tabId}_container`)!.parentElement!.classList.toggle('yui-hidden', tabId !== id);
      }
    });
  }
}

function wireFinishingRows(
  doc: Document,
  options: { disabled?: boolean; leadInChecked?: boolean; leadOutChecked?: boolean } = {},
): {
  leadInCheckboxClicks: number;
  leadOutCheckboxClicks: number;
} {
  const state = { leadInCheckboxClicks: 0, leadOutCheckboxClicks: 0 };
  const valueClass = options.disabled ? 'control_value_disabled' : 'control_value_enabled';
  const leadInChecked = options.leadInChecked ?? false;
  const leadOutChecked = options.leadOutChecked ?? false;

  doc.getElementById('Finish_acc')!.closest('a')!.addEventListener('click', () => {
    const container = doc.getElementById('Finish_acc_container')!;
    if (container.childElementCount > 0) return;
    container.innerHTML = `
      <div id="Finishing.LeadInSheets_row_cp">
        <div id="Finishing.LeadInSheets_value_cp" class="${valueClass}">
          <div id="Finishing.LeadInSheets_value_cp_left_checkBox" class="${leadInChecked ? 'check_box_selected' : 'check_box_unselected'}" value="${leadInChecked}"></div>
          <div id="Finishing.LeadInSheets_value_cp_right">4</div>
        </div>
      </div>
      <div id="Finishing.LeadOutSheets_row_cp">
        <div id="Finishing.LeadOutSheets_value_cp" class="${valueClass}">
          <div id="Finishing.LeadOutSheets_value_cp_left_checkBox" class="${leadOutChecked ? 'check_box_selected' : 'check_box_unselected'}" value="${leadOutChecked}"></div>
          <div id="Finishing.LeadOutSheets_value_cp_right">15</div>
        </div>
      </div>`;

    for (const [key, cbId, rightId, inputId] of [
      ['LeadIn', 'Finishing.LeadInSheets_value_cp_left_checkBox', 'Finishing.LeadInSheets_value_cp_right', 'Finishing.LeadInSheets'],
      ['LeadOut', 'Finishing.LeadOutSheets_value_cp_left_checkBox', 'Finishing.LeadOutSheets_value_cp_right', 'Finishing.LeadOutSheets'],
    ] as const) {
      const cb = doc.getElementById(cbId)!;
      cb.addEventListener('click', () => {
        if (options.disabled) return;
        if (key === 'LeadIn') state.leadInCheckboxClicks++;
        else state.leadOutCheckboxClicks++;
        const next = cb.getAttribute('value') !== 'true';
        cb.setAttribute('value', String(next));
        cb.className = next ? 'check_box_selected' : 'check_box_unselected';
      });

      doc.getElementById(rightId)!.addEventListener('click', () => {
        // PrintOS only activates the nested input when the row checkbox is selected.
        if (options.disabled || cb.getAttribute('value') !== 'true' || doc.getElementById(inputId)) return;
        const right = doc.getElementById(rightId)!;
        const initial = right.textContent?.trim() ?? '';
        const input = doc.createElement('input');
        input.id = inputId;
        input.type = 'text';
        input.value = initial;
        input.dataset.key = key;
        right.replaceChildren(input);
        input.addEventListener('change', () => {
          right.dataset.committed = input.value;
        });
      });
    }
  });
  return state;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('applyCutToFinishTab', () => {
  it('checks LeadOutSheets checkbox if unselected, writes nested input, and restores original tab', async () => {
    const doc = createFrameDocument();
    buildFinishTabs(doc, 'General_acc');
    const state = wireFinishingRows(doc, { leadOutChecked: false });

    const res = await applyCutToFinishTab(doc, 22, { useLeadIn: false, timeoutMs: 800 });
    expect(res).toEqual({ ok: true, sheets: 22, target: 'leadOut' });
    expect(state.leadOutCheckboxClicks).toBe(1);
    expect(state.leadInCheckboxClicks).toBe(0);
    const cb = doc.getElementById('Finishing.LeadOutSheets_value_cp_left_checkBox')!;
    expect(cb.getAttribute('value')).toBe('true');
    expect(cb.classList.contains('check_box_selected')).toBe(true);
    expect(doc.getElementById('Finishing.LeadOutSheets_value_cp_right')?.dataset.committed).toBe('22');
    expect(getActiveMainTabId(doc)).toBe('General_acc');
  });

  it('does not toggle LeadOutSheets checkbox again when already selected', async () => {
    const doc = createFrameDocument();
    buildFinishTabs(doc, 'General_acc');
    const state = wireFinishingRows(doc, { leadOutChecked: true });

    const res = await applyCutToFinishTab(doc, 18, { useLeadIn: false, timeoutMs: 800 });
    expect(res).toEqual({ ok: true, sheets: 18, target: 'leadOut' });
    expect(state.leadOutCheckboxClicks).toBe(0);
    expect(doc.getElementById('Finishing.LeadOutSheets_value_cp_right')?.dataset.committed).toBe('18');
  });

  it('checks LeadInSheets checkbox when useLeadIn is true and writes nested input', async () => {
    const doc = createFrameDocument();
    buildFinishTabs(doc, 'General_acc');
    const state = wireFinishingRows(doc, { leadInChecked: false });

    const res = await applyCutToFinishTab(doc, 7, { useLeadIn: true, timeoutMs: 800 });
    expect(res).toEqual({ ok: true, sheets: 7, target: 'leadIn' });
    expect(state.leadInCheckboxClicks).toBe(1);
    expect(doc.getElementById('Finishing.LeadInSheets_value_cp_left_checkBox')!.classList.contains('check_box_selected')).toBe(true);
    expect(doc.getElementById('Finishing.LeadInSheets_value_cp_right')?.dataset.committed).toBe('7');
    expect(getActiveMainTabId(doc)).toBe('General_acc');
    expect(readFinishTabSnapshot(doc).dieCutInputInks).toBeNull();
  });

  it('fails fast with a clear message when CUT rows are absent on Finish_acc', async () => {
    const doc = createFrameDocument();
    buildFinishTabs(doc, 'General_acc');
    doc.getElementById('Finish_acc')!.closest('a')!.addEventListener('click', () => {
      doc.getElementById('Finish_acc_container')!.innerHTML =
        '<div id="Finishing.PrintingSequenceImage_row_cp">No die-cut</div>';
    });

    const res = await applyCutToFinishTab(doc, 10, { useLeadIn: false, timeoutMs: 500 });
    expect(res.ok).toBe(false);
    expect(res.reason).toMatch(/отсутствуют настройки CUT/i);
    expect(getActiveMainTabId(doc)).toBe('General_acc');
  });

  it('reports unavailable when the CUT row is disabled and rejects negative values', async () => {
    const doc = createFrameDocument();
    buildFinishTabs(doc, 'General_acc');
    wireFinishingRows(doc, { disabled: true });

    const disabledRes = await applyCutToFinishTab(doc, 10, { useLeadIn: false, timeoutMs: 500 });
    expect(disabledRes.ok).toBe(false);
    expect(disabledRes.reason).toMatch(/недоступно/i);
    expect(getActiveMainTabId(doc)).toBe('General_acc');

    const invalidRes = await applyCutToFinishTab(doc, -1, { useLeadIn: false, timeoutMs: 200 });
    expect(invalidRes.ok).toBe(false);
  });
});
