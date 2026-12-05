import { useRef, useState } from 'preact/hooks';
import {
  getStorage,
  setStorageValues,
  type StorageSchema,
} from '../../shared/storage/storageClient';
import { Button } from '../../shared/ui/Button';
import { Checkbox } from '../../shared/ui/Checkbox';
import { exportSettingsBundle, parseSettingsBundle } from './settingsCodec';

async function readText(file: File): Promise<string> {
  if (typeof file.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('Не удалось прочитать файл настроек.'));
    reader.readAsText(file);
  });
}

function downloadSettings(raw: string) {
  const file = new Blob([raw], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  try {
    link.href = url;
    link.download = 'printos-helper-settings.json';
    link.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

export function SettingsTransfer() {
  const [includeKnives, setIncludeKnives] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  async function exportSettings() {
    setStatus('');
    setError('');
    try {
      const [settings, widgetPosition, widgetSize, widgetCollapsed, widgetPinned, knives] = await Promise.all([
        getStorage('settings'),
        getStorage('widgetPosition'),
        getStorage('widgetSize'),
        getStorage('widgetCollapsed'),
        getStorage('widgetPinned'),
        getStorage('knives'),
      ]);
      const raw = exportSettingsBundle({
        settings,
        widgetPosition,
        widgetSize,
        widgetCollapsed,
        widgetPinned,
        ...(includeKnives ? { knives } : {}),
      });
      downloadSettings(raw);
      setStatus(includeKnives
        ? 'Настройки и справочник ножей выгружены в printos-helper-settings.json.'
        : 'Настройки выгружены в printos-helper-settings.json.');
    } catch {
      setError('Не удалось выгрузить настройки. Повторите попытку.');
    }
  }

  async function importSettings(file?: File) {
    if (!file) return;
    setStatus('');
    setError('');
    try {
      const bundle = parseSettingsBundle(await readText(file));
      const values: Partial<StorageSchema> = {
        settings: bundle.settings,
        widgetPosition: bundle.widgetPosition,
        widgetSize: bundle.widgetSize,
        widgetCollapsed: bundle.widgetCollapsed,
        widgetPinned: bundle.widgetPinned,
      };
      if (bundle.knives) values.knives = bundle.knives;
      await setStorageValues(values);
      setStatus(bundle.knives
        ? 'Настройки и справочник ножей загружены.'
        : 'Настройки загружены.');
    } catch (reason) {
      setError(reason instanceof Error
        ? reason.message
        : 'Не удалось загрузить настройки. Проверьте выбранный файл.');
    }
  }

  return (
    <section class="settings-card" aria-labelledby="transfer-heading">
      <h2 id="transfer-heading">Экспорт и импорт настроек</h2>
      <p class="muted">Сохраните все настройки и положение панели в один файл.</p>
      <Checkbox label="Включить справочник ножей" checked={includeKnives}
        onChange={setIncludeKnives} />
      <div class="actions">
        <Button onClick={() => void exportSettings()}>Выгрузить настройки</Button>
        <Button onClick={() => fileInput.current?.click()}>Загрузить настройки</Button>
      </div>
      <input ref={fileInput} hidden type="file" accept=".json,application/json" aria-label="Файл настроек"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = '';
          void importSettings(file);
        }} />
      <p role="status" class="action-status">{status}</p>
      {error && <p role="alert" class="error">{error}</p>}
    </section>
  );
}
