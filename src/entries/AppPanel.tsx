import type { ComponentChildren } from 'preact';
import { useId, useState } from 'preact/hooks';
import { CalculatorView, type CalculatorViewProps } from '../features/calculator/CalculatorView';
import { KnifeSearchView } from '../features/knives/KnifeSearchView';
import { UpdateBanner } from '../features/updater/UpdateBanner';
import { runExtensionAction } from '../shared/extensionActions';
import { useSyncedStorage } from '../shared/storage/useSyncedStorage';
import type { PluginMode, PluginSettings } from '../shared/types/settings';
import { Button } from '../shared/ui/Button';
import { ErrorBoundary } from '../shared/ui/ErrorBoundary';
import { Icon } from '../shared/ui/Icon';
import { ModeTabs, MODE_LABELS } from '../shared/ui/ModeTabs';

interface PanelProps extends Partial<CalculatorViewProps> {
  preferredMode?: PluginMode;
  headerTools?: ComponentChildren;
  collapsed?: boolean;
  loading?: boolean;
}

const modes: PluginMode[] = ['knives', 'calculator'];

function Panel({
  snapshot = null,
  onReadFromJob,
  readingImposition,
  onApplyCopies,
  onApplyRows,
  onApplyCut,
  previewOpen,
  onPreviewOpenChange,
  preferredMode,
  headerTools,
  collapsed,
  loading,
}: PanelProps) {
  const [settings] = useSyncedStorage<PluginSettings | null>('settings', null);
  const [updateState] = useSyncedStorage('updateState');
  const [choice, setChoice] = useState<PluginMode | null>(null);
  const [settingsError, setSettingsError] = useState(false);
  const id = useId();
  const isLoading = Boolean(loading || readingImposition);
  const enabled = modes.filter((mode) => settings?.enabledModes[mode]);
  const active = [choice, preferredMode, settings?.defaultMode, ...enabled]
    .find((mode): mode is PluginMode => Boolean(mode && enabled.includes(mode)));
  const hasTabs = !collapsed && enabled.length > 1 && active !== undefined;
  async function openSettings() {
    setSettingsError(false);
    try {
      await runExtensionAction('openOptionsPage');
    } catch {
      setSettingsError(true);
    }
  }
  return (
    <section
      class={`panel${isLoading ? ' panel--loading' : ''}`}
      lang="ru"
      aria-label="PrintOS Помощник"
      aria-busy={isLoading || undefined}
      onKeyDownCapture={(event) => {
        if (isLoading) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
    >
      <header class="panel-header">
        <h1 aria-label="PrintOS Помощник"><span class="brand-mark" aria-hidden="true" />
          {!collapsed && <span class="brand-name">PrintOS Помощник</span>}
        </h1>
        {hasTabs && <ModeTabs modes={enabled} active={active} onChange={setChoice} idPrefix={id} />}
        {!collapsed && <Button variant="ghost" class="icon-button" aria-label="Настройки" title="Настройки"
          onClick={openSettings}><Icon name="settings" /></Button>}
        {headerTools}
      </header>
      <div hidden={collapsed} class="panel-content">
        {settingsError && <p class="error" role="alert">Не удалось открыть настройки. Повторите попытку.</p>}
        <UpdateBanner updateState={updateState} />
        {enabled.map((mode) => (
          <section key={mode} id={`${id}-panel-${mode}`} role={hasTabs ? 'tabpanel' : undefined}
            tabIndex={hasTabs ? 0 : undefined}
            aria-labelledby={hasTabs ? `${id}-tab-${mode}` : undefined}
            aria-label={hasTabs ? undefined : MODE_LABELS[mode]} hidden={mode !== active}>
            {mode === 'knives' ? <KnifeSearchView /> :
              <CalculatorView
                snapshot={snapshot}
                onReadFromJob={onReadFromJob}
                readingImposition={readingImposition}
                onApplyCopies={onApplyCopies}
                onApplyRows={onApplyRows}
                onApplyCut={onApplyCut}
                previewOpen={previewOpen}
                onPreviewOpenChange={onPreviewOpenChange}
              />}
          </section>
        ))}
        {!enabled.length && <p role="status">
          {settings ? 'Включите нужный режим в настройках.' : 'Загружаем настройки…'}
        </p>}
      </div>
    </section>
  );
}

export function AppPanel(props: PanelProps) {
  return <ErrorBoundary><Panel {...props} /></ErrorBoundary>;
}
