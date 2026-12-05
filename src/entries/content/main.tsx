import { render } from 'preact';
import { isHostAllowed } from '../../printos/domainGuard';
import { applyCopiesToGeneralTab, isJobPropertiesVisible, readGeneralTabSnapshot } from '../../printos/generalTabAdapter';
import { readImpositionWithTabSwitch } from '../../printos/impositionTabAdapter';
import { observePrintOsJob } from '../../printos/jobObserver';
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
    'mousedown', 'mouseup', 'pointerdown', 'pointermove', 'pointerup']) {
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

  function unmount() {
    generation++;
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

  function show() {
    if (!root || !snapshot) return;
    const session = generation;
    const isCurrent = () => session === generation && Boolean(root?.host.isConnected) &&
      isJobPropertiesVisible(document) && readGeneralTabSnapshot(document).jobName === jobName;
    async function read() {
      if (!isCurrent()) throw new Error('Задание изменилось.');
      const imposition = await readImpositionWithTabSwitch(document);
      if (!snapshot || !isCurrent() || !imposition.impositionLoaded) throw new Error('Данные оттиска недоступны.');
      snapshot = { ...snapshot, ...imposition };
      show();
    }
    const apply = (copies: number) => applyCopiesToGeneralTab(document, copies, undefined, isCurrent);
    render(<ErrorBoundary>
      <FloatingWidget snapshot={snapshot} onReadFromJob={read} onApplyCopies={apply} />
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
    }
    // Returning to the general tab can remove the imposition fields from the DOM.
    snapshot = !next.impositionLoaded && snapshot?.impositionLoaded ? {
      ...next, rowsPerCopy: snapshot.rowsPerCopy, repeatLengthMm: snapshot.repeatLengthMm, impositionLoaded: true,
    } : next;
    root ??= mountHost();
    show();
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
