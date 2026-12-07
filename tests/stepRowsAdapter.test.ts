import { afterEach, describe, expect, it, vi } from 'vitest';
import { getActiveMainTabId } from '../src/printos/generalTabAdapter';
import { readImpositionSnapshot } from '../src/printos/impositionTabAdapter';
import { applyRowsToImpositionTab } from '../src/printos/stepRowsAdapter';

function createFrameDocument(): Document {
  const frame = document.createElement('iframe');
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  if (!doc) throw new Error('iframe document is unavailable');
  doc.documentElement.innerHTML = '<head></head><body></body>';
  return doc;
}

function buildStepAndRepeatDom(
  doc: Document,
  options: {
    initialTab?: 'General_acc' | 'Imposition_acc' | 'Finish_acc';
    autoChecked?: boolean;
    colsText?: string;
    repeatText?: string;
    dynamicRowsOnUncheck?: boolean;
    clickToOpenInput?: boolean;
    updateRepeatOnRowsChange?: boolean;
  } = {},
) {
  const {
    initialTab = 'General_acc',
    autoChecked = true,
    colsText = '1 x 10',
    repeatText = '(↔) 304.4 x (↕) 963.08 мм',
    dynamicRowsOnUncheck = false,
    clickToOpenInput = false,
    updateRepeatOnRowsChange = true,
  } = options;
  const tabs = ['General_acc', 'Imposition_acc', 'Finish_acc'] as const;
  doc.documentElement.innerHTML = `<body><div id="job_properties_view" style="display: block;">
    <ul class="yui-nav">
      ${tabs.map((id) => `<li class="${id === initialTab ? 'selected' : ''}"><a href="#"><div id="${id}">${id}</div></a></li>`).join('')}
    </ul>
    <div class="yui-content">
      ${tabs.map((id) => `<div class="${id === initialTab ? '' : 'yui-hidden'}"><div id="${id}_container"></div></div>`).join('')}
    </div>
  </div></body>`;

  for (const id of tabs) {
    doc.getElementById(id)!.closest('a')!.addEventListener('click', (event) => {
      event.preventDefault();
      for (const li of doc.querySelectorAll('#job_properties_view .yui-nav li')) {
        const tabId = li.querySelector('[id$="_acc"]')?.id;
        li.classList.toggle('selected', tabId === id);
        const container = tabId ? doc.getElementById(`${tabId}_container`) : null;
        container?.parentElement?.classList.toggle('yui-hidden', tabId !== id);
      }
    });
  }

  const imp = doc.getElementById('Imposition_acc_container')!;
  const currentRows = Number.parseInt(colsText.split('x')[1]?.trim() ?? '10', 10);
  const initialRepeat = Number.parseFloat(repeatText.match(/↕\)\s*(\d+(?:\.\d+)?)/)?.[1] ?? '963.08');
  const stepMm = initialRepeat / currentRows;

  imp.innerHTML = `
    <div id="StepAndRepeat_body">
      <div class="condensed-property-container enabled" id="LnP_Layout.AutoStepAndRepeat_row_cp">
        <div id="LnP_Layout.AutoStepAndRepeat_value_cp">
          <div id="LnP_Layout.AutoStepAndRepeat_value_cp_checkBox"
            class="${autoChecked ? 'check_box_selected' : 'check_box_unselected'}"
            value="${autoChecked ? 'true' : 'false'}"></div>
        </div>
      </div>
      <div class="condensed-property-container ${autoChecked ? 'disabled' : 'enabled'}" id="LnP_Step.Columns_row_cp">
        <div id="LnP_Step.Columns_value_cp">${colsText}</div>
        ${
          dynamicRowsOnUncheck && autoChecked
            ? ''
            : clickToOpenInput
              ? `<div id="LnP_Step.Rows">${currentRows}</div>`
              : `<input id="LnP_Step.Rows" type="text" value="${currentRows}" ${autoChecked ? 'disabled' : ''} />`
        }
      </div>
    </div>
    <div id="LnP_Preview.ActualRepeatArea.Width_value">${repeatText}</div>`;

  const state = { checkboxClicks: 0, rowsClicks: 0, enterDispatched: false };

  const wireRowsControl = (rowsEl: HTMLElement) => {
    rowsEl.addEventListener('click', () => {
      state.rowsClicks++;
      if (clickToOpenInput && rowsEl.tagName !== 'INPUT') {
        rowsEl.innerHTML = `<input id="LnP_Step.Rows_edit" type="text" value="${currentRows}" />`;
      }
      const input = (rowsEl.tagName === 'INPUT' ? rowsEl : rowsEl.querySelector('input')) as HTMLInputElement | null;
      if (!input) return;
      input.addEventListener('keydown', (e) => {
        if ((e as KeyboardEvent).key === 'Enter') state.enterDispatched = true;
      });
      input.addEventListener('change', () => {
        const nextRows = Number.parseInt(input.value, 10);
        if (updateRepeatOnRowsChange && Number.isInteger(nextRows) && nextRows > 0) {
          doc.getElementById('LnP_Step.Columns_value_cp')!.textContent = `1 x ${nextRows}`;
          doc.getElementById('LnP_Preview.ActualRepeatArea.Width_value')!.textContent =
            `(↔) 304.4 x (↕) ${(stepMm * nextRows).toFixed(2)} мм`;
        }
      });
      setTimeout(() => {
        if (input.isConnected) input.value = String(currentRows);
      }, 20);
    });
  };

  const existingRows = doc.getElementById('LnP_Step.Rows');
  if (existingRows) wireRowsControl(existingRows);

  const checkbox = doc.getElementById('LnP_Layout.AutoStepAndRepeat_value_cp_checkBox')!;
  checkbox.addEventListener('click', () => {
    state.checkboxClicks++;
    const nextChecked = checkbox.getAttribute('value') !== 'true';
    checkbox.setAttribute('value', nextChecked ? 'true' : 'false');
    checkbox.className = nextChecked ? 'check_box_selected' : 'check_box_unselected';
    const row = doc.getElementById('LnP_Step.Columns_row_cp')!;
    row.classList.toggle('disabled', nextChecked);
    row.classList.toggle('enabled', !nextChecked);

    if (!nextChecked && dynamicRowsOnUncheck && !doc.getElementById('LnP_Step.Rows')) {
      setTimeout(() => {
        const input = doc.createElement('input');
        input.id = 'LnP_Step.Rows';
        input.type = 'text';
        input.value = String(currentRows);
        row.appendChild(input);
        wireRowsControl(input);
      }, 25);
    } else {
      const input = doc.getElementById('LnP_Step.Rows') as HTMLInputElement | null;
      if (input && input.tagName === 'INPUT') input.disabled = nextChecked;
    }
  });

  return state;
}

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe('stepRowsAdapter', () => {
  it('unchecks AutoStepAndRepeat, clicks LnP_Step.Rows, updates rows, and switches to General_acc', async () => {
    const doc = createFrameDocument();
    const state = buildStepAndRepeatDom(doc, {
      initialTab: 'Finish_acc',
      dynamicRowsOnUncheck: true,
    });

    const result = await applyRowsToImpositionTab(doc, 6, { minRows: 5, maxRows: 10, timeoutMs: 800 });
    expect(result.ok).toBe(true);
    expect(result.snapshot).toEqual({
      rowsPerCopy: 6,
      repeatLengthMm: 577.85,
      impositionLoaded: true,
    });
    expect(state.checkboxClicks).toBe(1);
    expect(state.rowsClicks).toBe(1);
    expect(state.enterDispatched).toBe(false);
    expect(doc.getElementById('LnP_Layout.AutoStepAndRepeat_value_cp_checkBox')!.getAttribute('value')).toBe('false');
    expect((doc.getElementById('LnP_Step.Rows') as HTMLInputElement).value).toBe('6');
    expect(getActiveMainTabId(doc)).toBe('General_acc');
  });

  it('does not re-check AutoStepAndRepeat if already unchecked and handles wrapper-to-input click', async () => {
    const doc = createFrameDocument();
    const state = buildStepAndRepeatDom(doc, {
      initialTab: 'Imposition_acc',
      autoChecked: false,
      colsText: '1 x 6',
      repeatText: '(↔) 304.4 x (↕) 577.85 мм',
      clickToOpenInput: true,
    });

    const result = await applyRowsToImpositionTab(doc, 8, { minRows: 5, maxRows: 10, timeoutMs: 800 });
    expect(result.ok).toBe(true);
    expect(result.snapshot?.rowsPerCopy).toBe(8);
    expect(state.checkboxClicks).toBe(0);
    expect(state.rowsClicks).toBe(1);
    expect(getActiveMainTabId(doc)).toBe('General_acc');
  });

  it('scales repeat length proportionally when PrintOS does not refresh preview synchronously', async () => {
    const doc = createFrameDocument();
    buildStepAndRepeatDom(doc, {
      initialTab: 'General_acc',
      updateRepeatOnRowsChange: false,
    });

    const result = await applyRowsToImpositionTab(doc, 5, { minRows: 5, maxRows: 10, timeoutMs: 500 });
    expect(result.ok).toBe(true);
    expect(result.snapshot).toEqual({
      rowsPerCopy: 5,
      repeatLengthMm: 481.54,
      impositionLoaded: true,
    });
    expect(getActiveMainTabId(doc)).toBe('General_acc');
  });

  it('enforces >= 480 mm and <= maxRows without modifying AutoStepAndRepeat', async () => {
    const doc = createFrameDocument();
    const state = buildStepAndRepeatDom(doc, { initialTab: 'General_acc' });

    const tooLow = await applyRowsToImpositionTab(doc, 4, { timeoutMs: 300 });
    expect(tooLow.ok).toBe(false);
    expect(tooLow.reason).toMatch(/480/);

    const tooHigh = await applyRowsToImpositionTab(doc, 11, { timeoutMs: 300 });
    expect(tooHigh.ok).toBe(false);
    expect(tooHigh.reason).toMatch(/Максимум 10/);

    expect(state.checkboxClicks).toBe(0);
    expect(getActiveMainTabId(doc)).toBe('General_acc');
  });

  it('reads LnP_Step.Rows value in readImpositionSnapshot when AutoStepAndRepeat is unchecked', () => {
    const doc = createFrameDocument();
    buildStepAndRepeatDom(doc, {
      initialTab: 'Imposition_acc',
      autoChecked: false,
      colsText: '1 x 10',
      repeatText: '(↔) 304.4 x (↕) 577.85 мм',
    });
    (doc.getElementById('LnP_Step.Rows') as HTMLInputElement).value = '6';
    expect(readImpositionSnapshot(doc)).toEqual({
      rowsPerCopy: 6,
      repeatLengthMm: 577.85,
      impositionLoaded: true,
    });
  });

  it('waits for control_value_enabled on LnP_Step.Columns_value_cp, clicks it to reveal LnP_Step.Rows, and waits for apply', async () => {
    vi.useFakeTimers();
    const doc = createFrameDocument();
    buildStepAndRepeatDom(doc, { initialTab: 'General_acc', dynamicRowsOnUncheck: true });

    const mask = doc.createElement('div');
    mask.id = 'custom_mask';
    mask.style.display = 'none';
    doc.body.appendChild(mask);

    const colsValue = doc.getElementById('LnP_Step.Columns_value_cp')!;
    colsValue.className = 'control_value_disabled';
    const oldCheckbox = doc.getElementById('LnP_Layout.AutoStepAndRepeat_value_cp_checkBox')!;
    const checkbox = oldCheckbox.cloneNode(true) as HTMLElement;
    oldCheckbox.replaceWith(checkbox);

    let checkboxClicks = 0;
    checkbox.addEventListener('click', () => {
      checkboxClicks++;
      setTimeout(() => {
        checkbox.setAttribute('value', 'false');
        checkbox.className = 'check_box_unselected';
        colsValue.className = 'control_value_enabled';
      }, 2800);
    });
    colsValue.addEventListener('click', () => {
      if (!colsValue.classList.contains('control_value_enabled') || doc.getElementById('LnP_Step.Rows')) return;
      const rowsInput = doc.createElement('input');
      rowsInput.id = 'LnP_Step.Rows';
      rowsInput.type = 'text';
      rowsInput.value = '10';
      doc.getElementById('LnP_Step.Columns_row_cp')!.appendChild(rowsInput);
      rowsInput.addEventListener('change', () => {
        mask.style.display = 'block';
        setTimeout(() => {
          doc.getElementById('LnP_Preview.ActualRepeatArea.Width_value')!.textContent = '(↔) 304.4 x (↕) 577.85 мм';
          mask.style.display = 'none';
        }, 1500);
      });
    });

    const promise = applyRowsToImpositionTab(doc, 6, { minRows: 5, maxRows: 10 });
    await vi.advanceTimersByTimeAsync(2850);
    await vi.advanceTimersByTimeAsync(900);
    expect(getActiveMainTabId(doc)).toBe('Imposition_acc');

    await vi.advanceTimersByTimeAsync(800);
    const result = await promise;
    expect(checkboxClicks).toBe(1);
    expect(result).toEqual({ ok: true, initialAutoRows: 10, snapshot: { rowsPerCopy: 6, repeatLengthMm: 577.85, impositionLoaded: true } });
    expect(getActiveMainTabId(doc)).toBe('General_acc');
  });
});
