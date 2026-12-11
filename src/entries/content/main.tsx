import { render } from 'preact';
import { rememberJobMaxRows } from '../../features/calculator/jobMaxRowsCache';
import type { RowBounds } from '../../features/calculator/rowBounds';
import { isHostAllowed } from '../../printos/domainGuard';
import { applyCutToFinishTab } from '../../printos/finishTabAdapter';
import { applyCopiesToGeneralTab, isJobPropertiesVisible, readGeneralTabSnapshot } from '../../printos/generalTabAdapter';
import { readImpositionDetailsWithTabSwitch } from '../../printos/impositionTabAdapter';
import { observePrintOsJob } from '../../printos/jobObserver';
import { PRINTOS_IDS, byId } from '../../printos/selectors';
import { applyRowsToImpositionTab } from '../../printos/stepRowsAdapter';
import { getStorage, subscribeToStorage } from '../../shared/storage/storageClient';
import theme from '../../shared/styles/theme.css?inline';
import type { PrintOsJobSnapshot } from '../../shared/types/calculator';
import type { PluginSettings } from '../../shared/types/settings';
import { ErrorBoundary } from '../../shared/ui/ErrorBoundary';
import { FloatingWidget } from './FloatingWidget';

function mountHost() {
  const host = document.createElement('div');
  host.id = 'printos-helper-root';
  host.lang = 'ru';
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = theme;
  const mount = document.createElement('div');
  shadow.append(style, mount);
  for (const type of ['click', 'dblclick', 'keydown', 'keyup', 'keypress', 'input', 'change',
    'mousedown', 'mouseup', 'pointerdown', 'pointermove', 'pointerup', 'wheel']) {
    shadow.addEventListener(type, (event) => event.stopPropagation());
  }
  document.documentElement.append(host);
  return { host, mount };
}

function connectToPrintOs() {
  let root: ReturnType<typeof mountHost> | null = null;
  let snapshot: PrintOsJobSnapshot | null = null;
  let jobName: string | null = null;
  let generation = 0;
  let autoReadGeneration = -1;
  let inFlightRead: { session: number; promise: Promise<void> } | null = null;
  let inFlightRows: { session: number; promise: Promise<unknown> } | null = null;
  let inFlightCut: { session: number; promise: Promise<unknown> } | null = null;

  function hasSessionOps(session: number) {
    return [inFlightRead, inFlightRows, inFlightCut].some((op) => op && op.session === session);
  }

  async function waitSessionOps(session: number) {
    for (const op of [inFlightRead, inFlightRows, inFlightCut]) {
      if (op && op.session === session) await op.promise.catch(() => {});
    }
  }

  function unmount() {
    generation++;
    autoReadGeneration = -1;
    inFlightRead = null;
    inFlightRows = null;
    inFlightCut = null;
    snapshot = null;
    jobName = null;
    if (!root) return;
    try {
      render(null, root.mount);
    } finally {
      root.host.remove();
      root = null;
    }
  }

  function isSessionCurrent(session: number) {
    return session === generation && Boolean(root?.host.isConnected) &&
      isJobPropertiesVisible(document) && readGeneralTabSnapshot(document).jobName === jobName;
  }

  function readForSession(session: number): Promise<void> {
    if (inFlightRead && inFlightRead.session === session) return inFlightRead.promise;
    if (!isSessionCurrent(session)) return Promise.reject(new Error('Задание изменилось.'));
    const entry = { session, promise: Promise.resolve() };
    entry.promise = (async () => {
      try {
        const { snapshot: imposition, autoStepAndRepeat, previewImageUrl } =
          await readImpositionDetailsWithTabSwitch(document);
        if (!snapshot || !isSessionCurrent(session) || !imposition.impositionLoaded) {
          throw new Error('Данные оттиска недоступны.');
        }
        snapshot = {
          ...snapshot,
          ...imposition,
          previewImageUrl: previewImageUrl ?? snapshot.previewImageUrl ?? null,
        };
        if (autoStepAndRepeat === true && imposition.rowsPerCopy !== null && jobName) {
          void rememberJobMaxRows(jobName, imposition.rowsPerCopy).catch(() => {});
        }
      } finally {
        if (inFlightRead === entry) inFlightRead = null;
        if (session === generation && root?.host.isConnected && snapshot) show();
      }
    })();
    inFlightRead = entry;
    show();
    return entry.promise;
  }

  async function applyRowsForSession(
    session: number,
    rows: number,
    bounds: RowBounds,
    targetCopies?: number,
  ): Promise<{ ok: boolean; reason?: string }> {
    if (hasSessionOps(session)) await waitSessionOps(session);
    if (!isSessionCurrent(session)) {
      return { ok: false, reason: 'Задание изменилось. Проверьте параметры.' };
    }
    const entry = {
      session,
      promise: (async () => {
        const result = await applyRowsToImpositionTab(document, rows, {
          minRows: bounds.minRows,
          maxRows: bounds.maxRows,
          isCurrentJob: () => isSessionCurrent(session),
        });
        if (result.ok && result.initialAutoRows && jobName) {
          void rememberJobMaxRows(jobName, result.initialAutoRows).catch(() => {});
        }
        if (!result.ok) return { ok: false, reason: result.reason };
        if (result.snapshot && snapshot && isSessionCurrent(session)) {
          snapshot = {
            ...snapshot,
            ...readGeneralTabSnapshot(document),
            ...result.snapshot,
            previewImageUrl: result.previewImageUrl ?? snapshot.previewImageUrl ?? null,
          };
        }
        if (targetCopies !== undefined && isSessionCurrent(session)) {
          const copiesRes = await applyCopiesToGeneralTab(
            document,
            targetCopies,
            undefined,
            () => isSessionCurrent(session),
          );
          if (!copiesRes.ok) {
            return {
              ok: false,
              reason: `Ряды обновлены (${rows}), но не удалось обновить копии: ${copiesRes.reason || 'проверьте поле копий.'}`,
            };
          }
          if (snapshot && isSessionCurrent(session)) {
            snapshot = { ...snapshot, ...readGeneralTabSnapshot(document), currentCopies: targetCopies };
          }
        }
        return { ok: true };
      })(),
    };
    inFlightRows = entry;
    try {
      return await entry.promise;
    } finally {
      if (inFlightRows === entry) inFlightRows = null;
      if (session === generation && root?.host.isConnected && snapshot) show();
    }
  }

  async function applyCutForSession(
    session: number,
    sheets: number,
    useLeadIn: boolean,
  ): Promise<{ ok: boolean; reason?: string }> {
    if (hasSessionOps(session)) await waitSessionOps(session);
    if (!isSessionCurrent(session)) {
      return { ok: false, reason: 'Задание изменилось. Проверьте параметры.' };
    }
    const entry = {
      session,
      promise: applyCutToFinishTab(document, sheets, {
        useLeadIn,
        isCurrentJob: () => isSessionCurrent(session),
      }),
    };
    inFlightCut = entry;
    try {
      const res = await entry.promise;
      return res.ok ? { ok: true } : { ok: false, reason: res.reason };
    } finally {
      if (inFlightCut === entry) inFlightCut = null;
      if (session === generation && root?.host.isConnected && snapshot) show();
    }
  }

  function show() {
    if (!root || !snapshot) return;
    const session = generation;
    const isCurrent = () => isSessionCurrent(session);
    const read = () => readForSession(session);
    const apply = async (copies: number) => {
      if (hasSessionOps(session)) await waitSessionOps(session);
      if (!isCurrent()) return { ok: false, reason: 'Задание изменилось. Проверьте тираж.' };
      const res = await applyCopiesToGeneralTab(document, copies, undefined, isCurrent);
      if (res.ok && snapshot && isCurrent()) {
        snapshot = { ...snapshot, ...readGeneralTabSnapshot(document), currentCopies: copies };
        show();
      }
      return res;
    };
    const applyRows = (rows: number, bounds: RowBounds, targetCopies?: number) =>
      applyRowsForSession(session, rows, bounds, targetCopies);
    const applyCut = (sheets: number, useLeadIn: boolean) =>
      applyCutForSession(session, sheets, useLeadIn);
    const waitingForJobTitle =
      snapshot.jobName === null && byId(document, PRINTOS_IDS.impositionAcc) !== null;
    const readingImposition = inFlightRead?.session === session;
    render(<ErrorBoundary>
      <FloatingWidget
        snapshot={snapshot}
        onReadFromJob={read}
        readingImposition={readingImposition}
        loading={readingImposition || waitingForJobTitle}
        onApplyCopies={apply}
        onApplyRows={applyRows}
        onApplyCut={applyCut}
      />
    </ErrorBoundary>, root.mount);
  }

  const stop = observePrintOsJob(document, (observation) => {
    if (!observation.visible) {
      unmount();
      return;
    }
    const next = observation.snapshot;
    if (next.jobName !== null && next.jobName !== jobName) {
      generation++;
      jobName = next.jobName;
      snapshot = null;
    } else if (inFlightRows?.session === generation || inFlightCut?.session === generation) {
      return;
    }
    // Returning to the general tab can remove the imposition fields from the DOM.
    const preservedPreview = next.previewImageUrl ?? snapshot?.previewImageUrl ?? null;
    snapshot = !next.impositionLoaded && snapshot?.impositionLoaded ? {
      ...next,
      rowsPerCopy: snapshot.rowsPerCopy,
      repeatLengthMm: snapshot.repeatLengthMm,
      impositionLoaded: true,
      previewImageUrl: preservedPreview,
    } : {
      ...next,
      previewImageUrl: preservedPreview,
    };
    root ??= mountHost();
    const needsThumbnailRead =
      byId(document, PRINTOS_IDS.showThumbnailsCheckbox) !== null && !snapshot.previewImageUrl;
    if ((!snapshot.impositionLoaded || needsThumbnailRead) && snapshot.jobName !== null &&
      autoReadGeneration !== generation && byId(document, PRINTOS_IDS.impositionAcc) !== null) {
      autoReadGeneration = generation;
      void readForSession(generation).catch(() => { /* Manual retry stays available in the UI. */ });
    } else {
      show();
    }
  });
  return () => { stop(); unmount(); };
}

async function startContent() {
  let disconnect: (() => void) | null = null;
  let settingsChanged = false;
  function configure(settings: PluginSettings) {
    const shouldShow = settings.showFloatingWidget !== false &&
      isHostAllowed(location.host, location.hostname, settings.allowedHosts);
    if (shouldShow) {
      disconnect ??= connectToPrintOs();
    } else {
      disconnect?.();
      disconnect = null;
    }
  }
  subscribeToStorage('settings', (settings) => {
    settingsChanged = true;
    configure(settings);
  });
  const initial = await getStorage('settings');
  if (!settingsChanged) configure(initial);
}

void startContent().catch(() => { /* The extension context can disappear during a reload. */ });
