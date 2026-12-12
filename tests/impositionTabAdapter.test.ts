import { afterEach, describe, expect, it } from 'vitest';
import { applyCopiesToGeneralTab, getActiveMainTabId } from '../src/printos/generalTabAdapter';
import { readImpositionDetailsWithTabSwitch, readImpositionWithTabSwitch } from '../src/printos/impositionTabAdapter';

function createFrameDocument(): Document {
  const frame = document.createElement('iframe');
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  if (!doc) throw new Error('iframe document is unavailable');
  doc.documentElement.innerHTML = '<head></head><body></body>';
  return doc;
}

function buildPrintOsTabs(doc: Document, initialTab: string): void {
  const tabs = ['General_acc', 'Prepress_acc', 'Imposition_acc', 'Print_acc'] as const;
  doc.documentElement.innerHTML = `<body><div id="job_properties_view" style="display: block;">
    <ul class="yui-nav">
      ${tabs.map((id) => `<li class="${id === initialTab ? 'selected' : ''}"><a href="#"><div id="${id}">${id}</div></a></li>`).join('')}
    </ul>
    <div class="yui-content">
      ${tabs.map((id) => `<div class="${id === initialTab ? '' : 'yui-hidden'}"><div id="${id}_container"></div></div>`).join('')}
    </div>
  </div></body>`;
}

function setSelected(doc: Document, tabId: string): void {
  for (const li of doc.querySelectorAll('#job_properties_view .yui-nav li')) {
    const id = li.querySelector('[id$="_acc"]')?.id;
    li.classList.toggle('selected', id === tabId);
    const container = id ? doc.getElementById(`${id}_container`) : null;
    container?.parentElement?.classList.toggle('yui-hidden', id !== tabId);
  }
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('impositionTabAdapter PrintOS tab activation and restore', () => {
  it('activates anchor-wrapped PrintOS tabs and restores non-General tabs like Print_acc', async () => {
    const doc = createFrameDocument();
    buildPrintOsTabs(doc, 'Print_acc');
    const seenEvents: string[] = [];
    for (const id of ['General_acc', 'Prepress_acc', 'Imposition_acc', 'Print_acc']) {
      const anchor = doc.getElementById(id)!.closest('a')!;
      anchor.addEventListener('click', (event) => {
        if (id === 'Imposition_acc') {
          seenEvents.push(`click:${event.cancelable}`);
        }
        event.preventDefault();
        setSelected(doc, id);
        if (id === 'Imposition_acc') {
          doc.getElementById('Imposition_acc_container')!.innerHTML =
            '<div id="LnP_Step.Columns_value_cp">1 x 12</div>' +
            '<div id="LnP_Preview.ActualRepeatArea.Width_value">(↔) 300 x (↕) 845.5 мм</div>';
        }
      });
    }

    const result = await readImpositionWithTabSwitch(doc, 1000);
    expect(result).toEqual({
      rowsPerCopy: 12,
      repeatLengthMm: 845.5,
      impositionLoaded: true,
    });
    expect(seenEvents).toEqual(['click:true']);
    expect(getActiveMainTabId(doc)).toBe('Print_acc');
  });

  it('retries tab activation when PrintOS binds the tab handler shortly after opening', async () => {
    const doc = createFrameDocument();
    buildPrintOsTabs(doc, 'General_acc');

    setTimeout(() => {
      doc.getElementById('Imposition_acc')!.closest('a')!.addEventListener('click', (event) => {
        event.preventDefault();
        setSelected(doc, 'Imposition_acc');
        doc.getElementById('Imposition_acc_container')!.innerHTML =
          '<div id="LnP_Step.Columns_value_cp">2 x 6</div>' +
          '<div id="LnP_Preview.ActualRepeatArea.Width_value">310 x 640.25 мм</div>';
      });
      doc.getElementById('General_acc')!.closest('a')!.addEventListener('click', (event) => {
        event.preventDefault();
        setSelected(doc, 'General_acc');
      });
    }, 80);

    await expect(readImpositionWithTabSwitch(doc, 1200)).resolves.toEqual({
      rowsPerCopy: 6,
      repeatLengthMm: 640.25,
      impositionLoaded: true,
    });
    expect(getActiveMainTabId(doc)).toBe('General_acc');
  });

  it('clicks LnP_Preview.ShowThumbnails once and waits for thumbnail=true preview URL', async () => {
    const doc = createFrameDocument();
    buildPrintOsTabs(doc, 'General_acc');
    const imp = doc.getElementById('Imposition_acc_container')!;
    let thumbClicks = 0;

    const wireThumb = () => {
      const cb = doc.getElementById('LnP_Preview.ShowThumbnails')!;
      cb.addEventListener('click', () => {
        thumbClicks++;
        cb.setAttribute('value', 'true');
        cb.className = 'check_box_selected';
        setTimeout(() => {
          doc.getElementById('preview_img')?.setAttribute(
            'src',
            '/prodflow/rest/jobs/9e1671/imppreview?thumbnail=true&rand=2',
          );
        }, 30);
      });
    };

    doc.getElementById('Imposition_acc')!.closest('a')!.addEventListener('click', (event) => {
      event.preventDefault();
      setSelected(doc, 'Imposition_acc');
      imp.innerHTML =
        '<div id="LnP_Step.Columns_value_cp">1 x 10</div>' +
        '<div id="LnP_Preview.ActualRepeatArea.Width_value">(↔) 304.4 x (↕) 963.08 мм</div>' +
        '<div id="LnP_Preview.ShowThumbnails" class="check_box_unselected" value="false"></div>' +
        '<div id="previewAreaBody"><img id="preview_img" src="/prodflow/rest/jobs/9e1671/imppreview?thumbnail=false&rand=1"></div>';
      wireThumb();
    });
    doc.getElementById('General_acc')!.closest('a')!.addEventListener('click', (event) => {
      event.preventDefault();
      setSelected(doc, 'General_acc');
    });

    const details = await readImpositionDetailsWithTabSwitch(doc, 1000);
    expect(thumbClicks).toBe(1);
    expect(details).toEqual({
      snapshot: { rowsPerCopy: 10, repeatLengthMm: 963.08, impositionLoaded: true },
      autoStepAndRepeat: null,
      previewImageUrl: new URL('/prodflow/rest/jobs/9e1671/imppreview?thumbnail=true&rand=2', doc.baseURI).href,
    });
    expect(getActiveMainTabId(doc)).toBe('General_acc');
  });

  it('activates ShowThumbnails even if imposition metrics were already in DOM on General_acc', async () => {
    const doc = createFrameDocument();
    buildPrintOsTabs(doc, 'General_acc');
    doc.getElementById('Imposition_acc_container')!.innerHTML =
      '<div id="LnP_Step.Columns_value_cp">1 x 10</div>' +
      '<div id="LnP_Preview.ActualRepeatArea.Width_value">(↔) 304.4 x (↕) 963.08 мм</div>' +
      '<div id="LnP_Preview.ShowThumbnails" class="check_box_unselected" value="false"></div>' +
      '<div id="previewAreaBody"><img id="preview_img" src="/prodflow/rest/jobs/abc/imppreview?thumbnail=false"></div>';

    doc.getElementById('Imposition_acc')!.closest('a')!.addEventListener('click', (event) => {
      event.preventDefault();
      setSelected(doc, 'Imposition_acc');
    });
    doc.getElementById('General_acc')!.closest('a')!.addEventListener('click', (event) => {
      event.preventDefault();
      setSelected(doc, 'General_acc');
    });
    doc.getElementById('LnP_Preview.ShowThumbnails')!.addEventListener('click', () => {
      const cb = doc.getElementById('LnP_Preview.ShowThumbnails')!;
      cb.setAttribute('value', 'true');
      cb.className = 'check_box_selected';
      doc.getElementById('preview_img')!.setAttribute('src', '/prodflow/rest/jobs/abc/imppreview?thumbnail=true');
    });

    const details = await readImpositionDetailsWithTabSwitch(doc, 1000);
    expect(details.previewImageUrl).toBe(new URL('/prodflow/rest/jobs/abc/imppreview?thumbnail=true', doc.baseURI).href);
    expect(getActiveMainTabId(doc)).toBe('General_acc');
  });

  it('retries clicking ShowThumbnails if PrintOS binds the handler asynchronously and waits for delayed backend thumbnail', async () => {
    const doc = createFrameDocument();
    buildPrintOsTabs(doc, 'General_acc');
    const imp = doc.getElementById('Imposition_acc_container')!;
    doc.getElementById('Imposition_acc')!.closest('a')!.addEventListener('click', (event) => {
      event.preventDefault();
      setSelected(doc, 'Imposition_acc');
      imp.innerHTML =
        '<div id="LnP_Step.Columns_value_cp">1 x 10</div>' +
        '<div id="LnP_Preview.ActualRepeatArea.Width_value">(↔) 304.4 x (↕) 963.08 мм</div>' +
        '<div id="LnP_Preview.ShowThumbnails" class="check_box_unselected" value="false"></div>' +
        '<div id="previewAreaBody"><img id="preview_img" src="/prodflow/rest/jobs/xyz/imppreview?thumbnail=false"></div>';
      setTimeout(() => {
        const cb = doc.getElementById('LnP_Preview.ShowThumbnails')!;
        cb.addEventListener('click', () => {
          cb.setAttribute('value', 'true');
          cb.className = 'check_box_selected';
          setTimeout(() => {
            doc.getElementById('preview_img')?.setAttribute(
              'src',
              '/prodflow/rest/jobs/xyz/imppreview?thumbnail=true&rand=99',
            );
          }, 120);
        });
      }, 150);
    });
    doc.getElementById('General_acc')!.closest('a')!.addEventListener('click', (event) => {
      event.preventDefault();
      setSelected(doc, 'General_acc');
    });

    const details = await readImpositionDetailsWithTabSwitch(doc, 2000);
    expect(details.previewImageUrl).toBe(
      new URL('/prodflow/rest/jobs/xyz/imppreview?thumbnail=true&rand=99', doc.baseURI).href,
    );
    expect(getActiveMainTabId(doc)).toBe('General_acc');
  });
});

describe('applyCopiesToGeneralTab with Job.DefaultCopies', () => {
  it('targets #Job.DefaultCopies instead of preceding radio inputs, skips Enter submit, and resists post-open reset', async () => {
    const doc = createFrameDocument();
    buildPrintOsTabs(doc, 'General_acc');
    doc.getElementById('General_acc_container')!.innerHTML = `
      <div id="QuantityBlock_body">
        <div id="LnP_Job.IsPrintByLength_row_cp">
          <div id="LnP_Job.IsPrintByLength_value_cp">
            <div id="Job.DefaultCopies_stringValue">Копии: 25</div>
          </div>
        </div>
      </div>`;
    let enterDispatched = false;
    doc.getElementById('LnP_Job.IsPrintByLength_row_cp')!.addEventListener('click', () => {
      const body = doc.getElementById('QuantityBlock_body')!;
      if (doc.getElementById('Job.DefaultCopies')) return;
      body.insertAdjacentHTML('beforeend', `
        <input type="radio" name="qtyMode" value="copies" checked />
        <input id="Job.DefaultCopies" type="text" value="25" />
        <input type="radio" name="qtyMode" value="length" />
        <input id="LnP_Job.TotalLength" type="text" value="25" disabled />
      `);
      const input = doc.getElementById('Job.DefaultCopies') as HTMLInputElement;
      input.addEventListener('keydown', (e) => {
        if ((e as KeyboardEvent).key === 'Enter' || (e as KeyboardEvent).keyCode === 13) {
          enterDispatched = true;
        }
      });
      // Simulate PrintOS initializing the newly opened input asynchronously.
      setTimeout(() => {
        input.value = '25';
        input.focus();
      }, 20);
    });

    await expect(applyCopiesToGeneralTab(doc, 160, 500)).resolves.toEqual({ ok: true });
    expect((doc.getElementById('Job.DefaultCopies') as HTMLInputElement).value).toBe('160');
    expect(enterDispatched).toBe(false);

    // Repeating the click when input is already open also updates without Enter submit.
    await expect(applyCopiesToGeneralTab(doc, 200, 500)).resolves.toEqual({ ok: true });
    expect((doc.getElementById('Job.DefaultCopies') as HTMLInputElement).value).toBe('200');
    expect(enterDispatched).toBe(false);
  });

  it('waits for disabled #Job.DefaultCopies in #popups_div to become enabled', async () => {
    const doc = createFrameDocument();
    buildPrintOsTabs(doc, 'General_acc');
    doc.getElementById('General_acc_container')!.innerHTML = `
      <div id="QuantityBlock_body">
        <div id="LnP_Job.IsPrintByLength_row_cp">
          <div id="Job.DefaultCopies_stringValue">Копии: 25</div>
        </div>
      </div>`;
    doc.body.insertAdjacentHTML(
      'beforeend',
      '<div id="popups_div"><input id="Job.DefaultCopies" type="text" value="25" disabled /></div>',
    );
    doc.getElementById('LnP_Job.IsPrintByLength_row_cp')!.addEventListener('click', () => {
      setTimeout(() => {
        const input = doc.getElementById('Job.DefaultCopies') as HTMLInputElement | null;
        if (input) input.disabled = false;
      }, 20);
    });

    await expect(applyCopiesToGeneralTab(doc, 240, 500)).resolves.toEqual({ ok: true });
    expect((doc.getElementById('Job.DefaultCopies') as HTMLInputElement).value).toBe('240');
  });
});
