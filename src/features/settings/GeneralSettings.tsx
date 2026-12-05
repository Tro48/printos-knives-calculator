import { useRef, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { normalizeHostEntry } from '../../printos/domainGuard';
import { useSyncedStorage } from '../../shared/storage/useSyncedStorage';
import type { PluginMode } from '../../shared/types/settings';
import { Button } from '../../shared/ui/Button';
import { Checkbox } from '../../shared/ui/Checkbox';
import { FinishingSettings } from './FinishingSettings';
import { ReleaseSettings } from './ReleaseSettings';
import { SettingsTransfer } from './SettingsTransfer';

const modes: ReadonlyArray<[PluginMode, string]> = [
  ['knives', 'Информация о ноже'], ['calculator', 'Умный калькулятор'],
];

function parseHost(raw: string): string | null {
  const entry = normalizeHostEntry(raw);
  const wildcard = entry.startsWith('*.');
  const address = wildcard ? entry.slice(2) : entry;
  if (!address || /[\s@\\*%]/.test(address) || address.endsWith(':')) return null;
  try {
    const url = new URL(`http://${address}`);
    const host = url.hostname.replace(/\.$/, '');
    if (!host || host.includes('..')) return null;
    const port = address.match(/:(\d+)$/)?.[1];
    return (wildcard ? '*.' : '') + host + (port ? `:${Number(port)}` : '');
  } catch {
    return null;
  }
}

export function GeneralSettings() {
  const [settings, setSettings, loaded] = useSyncedStorage('settings');
  const [updateState] = useSyncedStorage('updateState');
  const [rawHost, setRawHost] = useState('');
  const [hostError, setHostError] = useState('');
  const [hostStatus, setHostStatus] = useState('');
  const hostInput = useRef<HTMLInputElement>(null);
  if (!loaded) return <p role="status">Загружаем настройки…</p>;

  function toggle(mode: PluginMode, checked: boolean) {
    void setSettings((prev) => {
      const enabledModes = { ...prev.enabledModes, [mode]: checked };
      const defaultMode = enabledModes[prev.defaultMode] ? prev.defaultMode :
        modes.find(([key]) => enabledModes[key])?.[0] ?? prev.defaultMode;
      return { ...prev, enabledModes, defaultMode };
    });
  }

  function addHost(event: JSX.TargetedSubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const entry = parseHost(rawHost);
    const duplicate = settings.allowedHosts.some((host) => parseHost(host) === entry);
    const error = !entry ? 'Введите домен или IP-адрес. При необходимости укажите порт.' :
      duplicate ? 'Этот адрес уже есть в списке.' : '';
    setHostError(error);
    hostInput.current?.focus();
    if (!entry || error) return;
    void setSettings((prev) => ({ ...prev, allowedHosts: [...prev.allowedHosts, entry] }));
    setRawHost('');
    setHostStatus(`Адрес ${entry} добавлен.`);
  }

  function removeHost(host: string) {
    void setSettings((prev) => ({ ...prev, allowedHosts: prev.allowedHosts.filter((item) => item !== host) }));
    setHostStatus(`Адрес ${host} удалён.`);
    setHostError('');
    hostInput.current?.focus();
  }

  const enabled = modes.filter(([mode]) => settings.enabledModes[mode]);
  return (
    <div class="settings-grid">
      <section class="settings-card" aria-labelledby="modes-heading">
        <h2 id="modes-heading">Режимы работы</h2>
        <div class="mode-choices">{modes.map(([mode, label]) =>
          <Checkbox key={mode} label={label} checked={settings.enabledModes[mode]}
            onChange={(checked) => toggle(mode, checked)} />)}</div>
        <Checkbox label="Показывать виджет на странице PrintOS"
          checked={settings.showFloatingWidget !== false}
          onChange={(showFloatingWidget) => void setSettings((prev) => ({ ...prev, showFloatingWidget }))} />
        <div class="field">
          <label for="default-mode">Режим по умолчанию при открытии</label>
          <select id="default-mode" disabled={!enabled.length}
            value={enabled.some(([key]) => key === settings.defaultMode) ? settings.defaultMode : enabled[0]?.[0] ?? ''}
            onChange={(event) => {
              const mode = modes.find(([key]) => key === event.currentTarget.value)?.[0];
              if (mode) void setSettings((prev) => ({ ...prev, defaultMode: mode }));
            }}>
            {!enabled.length && <option value="">Нет включённых режимов</option>}
            {enabled.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </div>
        {!enabled.length && <p role="alert" class="notice">Оба режима отключены. Включите хотя бы один, чтобы пользоваться панелью.</p>}
      </section>
      <section class="settings-card" aria-labelledby="hosts-heading">
        <h2 id="hosts-heading">Домены и IP-адреса HP PrintOS</h2>
        <p class="muted">Виджет открывается на страницах заданий по этим адресам.</p>
        <form class="field" onSubmit={addHost}>
          <label for="host-entry">Домен или IP-адрес</label>
          <div class="input-action">
            <input id="host-entry" ref={hostInput} value={rawHost} autoComplete="off" spellcheck={false}
              placeholder="192.168.1.50:8080" aria-invalid={hostError ? 'true' : undefined}
              aria-describedby={hostError ? 'host-error' : undefined} onInput={(event) => {
                setRawHost(event.currentTarget.value); setHostError(''); setHostStatus('');
              }} />
            <Button type="submit">Добавить</Button>
          </div>
          {hostError && <p id="host-error" role="alert" class="error">{hostError}</p>}
        </form>
        {settings.allowedHosts.length ? <ul class="host-list" aria-label="Разрешённые адреса">
          {settings.allowedHosts.map((host) => <li key={host}>
            <span>{host}</span>
            <Button variant="ghost" aria-label={`Удалить ${host}`} onClick={() => removeHost(host)}>Удалить</Button>
          </li>)}
        </ul> : <p class="empty-hosts">Список адресов пуст.</p>}
        <p class="action-status" role="status">{hostStatus}</p>
      </section>
      <FinishingSettings settings={settings}
        onChange={(finishingOptions) => setSettings((prev) => ({ ...prev, finishingOptions }))} />
      <SettingsTransfer />
      <ReleaseSettings repo={settings.githubRepo} updateState={updateState}
        onSave={(githubRepo) => setSettings((prev) => ({ ...prev, githubRepo }))} />
    </div>
  );
}
