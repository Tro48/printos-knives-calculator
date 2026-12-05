import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';

import { readFinishTabSnapshot } from '../src/printos/finishTabAdapter';
import {
  applyCopiesToGeneralTab,
  getActiveMainTabId,
  isJobPropertiesVisible,
  readGeneralTabSnapshot,
} from '../src/printos/generalTabAdapter';
import {
  readImpositionSnapshot,
  readImpositionWithTabSwitch,
} from '../src/printos/impositionTabAdapter';
import {
  observePrintOsJob,
  readFullJobSnapshot,
  type PrintOsObservation,
} from '../src/printos/jobObserver';

const ARTIFACT_DIR = resolve(process.cwd(), 'артефакты');
const HAS_ARTIFACTS = existsSync(resolve(ARTIFACT_DIR, 'job.txt'));
const TAB_IDS = ['General_acc', 'Imposition_acc', 'Finish_acc'] as const;

function loadArtifact(fileName: string): void {
  document.documentElement.innerHTML = readFileSync(
    resolve(ARTIFACT_DIR, fileName),
    'utf8',
  );
}

function el<T extends HTMLElement = HTMLElement>(doc: Document, id: string): T {
  const element = doc.getElementById(id);
  if (!element) {
    throw new Error(`Missing #${id}`);
  }
  return element as T;
}

function setActiveTab(doc: Document, tabId: string): void {
  for (const id of TAB_IDS) {
    el(doc, id).closest('li')?.classList.toggle('selected', id === tabId);
  }
}

function createFrameDocument(): Document {
  const frame = document.createElement('iframe');
  document.body.appendChild(frame);
  const frameDocument = frame.contentDocument;
  if (!frameDocument) {
    throw new Error('iframe document is unavailable');
  }
  frameDocument.documentElement.innerHTML = '<head></head><body></body>';
  return frameDocument;
}

function buildSyntheticDocument(
  doc: Document,
  options: {
    initialTab?: 'General_acc' | 'Imposition_acc';
    withQuantityBlock?: boolean;
  } = {},
): void {
  const { initialTab = 'General_acc', withQuantityBlock = false } = options;
  const quantityBlock = withQuantityBlock
    ? `<div id="QuantityBlock_body">
         <div id="LnP_Job.IsPrintByLength_row_cp">
           <div id="LnP_Job.IsPrintByLength_value_cp">
             <div id="Job.DefaultCopies_stringValue">Копии: 25</div>
             <div id="LnP_Job.TotalLength_stringValue">Длина: 25 m</div>
           </div>
         </div>
       </div>`
    : '';

  doc.documentElement.innerHTML = `<body><div id="job_properties_view" style="display: block;">
    <ul class="yui-nav"><li><div id="General_acc">Общие</div></li><li><div id="Imposition_acc">Шаг и оттиск</div></li><li><div id="Finish_acc">Отделка</div></li></ul>
    <div class="yui-content"><div><div id="General_acc_container">${quantityBlock}</div></div>
    <div class="yui-hidden"><div id="Imposition_acc_container"><div id="LnP_Step.Columns_value_cp"></div><div id="LnP_Preview.ActualRepeatArea.Width_value"></div></div></div>
    <div class="yui-hidden"><div id="Finish_acc_container"></div></div></div></div></body>`;
  setActiveTab(doc, initialTab);
}

function wireTabSelection(doc: Document): void {
  for (const id of TAB_IDS) {
    el(doc, id).addEventListener('click', () => setActiveTab(doc, id));
  }
}

function wireImpositionFields(doc: Document, shouldPopulate: boolean): void {
  wireTabSelection(doc);
  el(doc, 'Imposition_acc').addEventListener('click', () => {
    if (!shouldPopulate) {
      return;
    }
    el(doc, 'LnP_Step.Columns_value_cp').textContent = '1 x 10';
    el(doc, 'LnP_Preview.ActualRepeatArea.Width_value').textContent =
      '(↔) 304.4 x (↕) 963.08 мм';
  });
}

function wireQuantityInputInsertion(
  doc: Document,
  onCreated: (input: HTMLInputElement) => void,
): void {
  const insert = (): void => {
    const body = el(doc, 'QuantityBlock_body');
    if (body.querySelector('input')) {
      return;
    }
    const input = doc.createElement('input');
    input.id = 'Job.DefaultCopies_input';
    body.appendChild(input);
    onCreated(input);
  };
  el(doc, 'Job.DefaultCopies_stringValue').addEventListener('click', insert);
  el(doc, 'LnP_Job.IsPrintByLength_row_cp').addEventListener('click', insert);
}

async function waitForCondition(
  predicate: () => boolean,
  timeoutMs = 1000,
): Promise<void> {
  const startedAt = Date.now();
  while (!predicate()) {
    if (Date.now() - startedAt > timeoutMs) {
      throw new Error('Condition was not met before the timeout');
    }
    await new Promise<void>((resolveWait) => setTimeout(resolveWait, 5));
  }
}

afterEach(() => {
  document.documentElement.innerHTML = '<head></head><body></body>';
});

describe.runIf(HAS_ARTIFACTS)('real HP PrintOS snapshots', () => {
  it('reads job.txt general values and full snapshot', () => {
    loadArtifact('job.txt');
    expect(isJobPropertiesVisible(document)).toBe(true);
    expect(getActiveMainTabId(document)).toBe('General_acc');
    expect(readGeneralTabSnapshot(document)).toMatchObject({
      jobName: '87853_BL2.pdf',
      currentCopies: 25,
      currentMeters: 25,
    });
    expect(readFullJobSnapshot(document)).toMatchObject({
      rowsPerCopy: 10,
      repeatLengthMm: 963.08,
    });
  });

  it('reads step and ottisk.txt imposition values', () => {
    loadArtifact('step and ottisk.txt');
    expect(getActiveMainTabId(document)).toBe('Imposition_acc');
    expect(readImpositionSnapshot(document)).toEqual({
      rowsPerCopy: 10,
      repeatLengthMm: 963.08,
      impositionLoaded: true,
    });
  });

  it('reads cuts.txt finish values without throwing', () => {
    loadArtifact('cuts.txt');
    expect(getActiveMainTabId(document)).toBe('Finish_acc');
    expect(readFinishTabSnapshot(document)).toEqual({
      leadInSheets: 4,
      leadOutSheets: 15,
      printingSequence: null,
      dieCutInputInks: 'CUT',
      dieCutOutputInks: 'Black',
    });
  });
});

describe('isJobPropertiesVisible', () => {
  it('returns false when the view is hidden or absent', () => {
    document.documentElement.innerHTML =
      '<body><div id="job_properties_view" style="display: none;"></div></body>';
    expect(isJobPropertiesVisible(document)).toBe(false);
    document.documentElement.innerHTML = '<body><div></div></body>';
    expect(isJobPropertiesVisible(document)).toBe(false);
  });

  it('extracts synthetic finish tab fields safely', () => {
    document.documentElement.innerHTML = `<div id="Finish_acc_container">
      <div id="Finishing.LeadInSheets_value_cp_right">4</div>
      <div id="Finishing.DieCutInputInks_value_cp">CUT</div></div>`;
    expect(readFinishTabSnapshot(document)).toMatchObject({ leadInSheets: 4, dieCutInputInks: 'CUT' });
  });
});

describe('readImpositionWithTabSwitch', () => {
  it('waits for fields after clicking the tab and restores the original tab', async () => {
    const doc = createFrameDocument();
    buildSyntheticDocument(doc, { initialTab: 'General_acc' });
    wireImpositionFields(doc, true);
    await expect(readImpositionWithTabSwitch(doc, 500)).resolves.toEqual({
      rowsPerCopy: 10,
      repeatLengthMm: 963.08,
      impositionLoaded: true,
    });
    expect(getActiveMainTabId(doc)).toBe('General_acc');
  });

  it('returns an unloaded snapshot on timeout and still restores the tab', async () => {
    const doc = createFrameDocument();
    buildSyntheticDocument(doc, { initialTab: 'General_acc' });
    wireImpositionFields(doc, false);
    await expect(readImpositionWithTabSwitch(doc, 60)).resolves.toEqual({
      rowsPerCopy: null,
      repeatLengthMm: null,
      impositionLoaded: false,
    });
    expect(getActiveMainTabId(doc)).toBe('General_acc');
  });
});

describe('applyCopiesToGeneralTab', () => {
  it('switches tabs, writes the value and dispatches YUI events', async () => {
    const doc = createFrameDocument();
    buildSyntheticDocument(doc, {
      initialTab: 'Imposition_acc',
      withQuantityBlock: true,
    });
    wireTabSelection(doc);
    const events: string[] = [];
    wireQuantityInputInsertion(doc, (input) => {
      input.addEventListener('input', () => events.push('input'));
      input.addEventListener('change', () => events.push('change'));
      input.addEventListener('keydown', (event) => {
        events.push(`keydown:${(event as KeyboardEvent).key}`);
      });
      input.addEventListener('blur', () => events.push('blur'));
    });
    await expect(applyCopiesToGeneralTab(doc, 160, 500)).resolves.toEqual({
      ok: true,
    });
    const input = doc.querySelector<HTMLInputElement>(
      '#QuantityBlock_body input',
    );
    expect(getActiveMainTabId(doc)).toBe('General_acc');
    expect(input?.value).toBe('160');
    expect(events).toEqual(['input', 'change', 'keydown:Enter', 'blur']);
  });

  it('returns a failure reason when no input appears before the timeout', async () => {
    const doc = createFrameDocument();
    buildSyntheticDocument(doc, {
      initialTab: 'General_acc',
      withQuantityBlock: true,
    });
    wireTabSelection(doc);
    const result = await applyCopiesToGeneralTab(doc, 160, 30);
    expect(result.ok).toBe(false);
    expect(result.reason).toBeTruthy();
  });

  it.each([0, -5, 1.5])('rejects invalid copy count %s', async (copies) => {
    const result = await applyCopiesToGeneralTab(document, copies, 30);
    expect(result.ok).toBe(false);
    expect(result.reason).toBeTruthy();
  });
});

describe('observePrintOsJob', () => {
  it('emits initial and updated observations, then stops after disconnect', async () => {
    buildSyntheticDocument(document, { withQuantityBlock: true });
    const name = document.createElement('div');
    name.id = 'Job.Name_value_cp';
    name.textContent = '87853_BL2.pdf';
    el(document, 'General_acc_container').appendChild(name);
    const observations: PrintOsObservation[] = [];
    const disconnect = observePrintOsJob(
      document,
      (observation) => observations.push(observation),
      0,
    );
    expect(observations).toHaveLength(1);
    expect(observations[0]?.visible).toBe(true);
    expect(observations[0]?.snapshot.jobName).toBe('87853_BL2.pdf');

    name.textContent = 'NEW_JOB.pdf';
    await waitForCondition(
      () => observations.at(-1)?.snapshot.jobName === 'NEW_JOB.pdf',
    );
    el(document, 'job_properties_view').style.display = 'none';
    await waitForCondition(() => observations.at(-1)?.visible === false);

    const countBeforeDisconnect = observations.length;
    disconnect();
    name.textContent = 'AFTER_DISCONNECT.pdf';
    el(document, 'job_properties_view').style.display = 'block';
    await new Promise<void>((resolveWait) => setTimeout(resolveWait, 50));
    expect(observations).toHaveLength(countBeforeDisconnect);
  });
});
