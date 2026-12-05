import { act, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GeneralSettings } from '../src/features/settings/GeneralSettings';
import {
  exportSettingsBundle,
  parseSettingsBundle,
  type SettingsBundlePayload,
} from '../src/features/settings/settingsCodec';
import {
  getDefaultValue,
  getStorage,
  setStorageValues,
} from '../src/shared/storage/storageClient';
import type { KnifeRecord } from '../src/shared/types/knife';

const knife: KnifeRecord = {
  id: 'foil-knife', name: 'НР-0055', streams: '6+6', shape: 'круг',
  size: '19,5×19,5', codesPerSheet: '50',
};

const data: SettingsBundlePayload = {
  settings: {
    enabledModes: { knives: true, calculator: false },
    defaultMode: 'knives',
    allowedHosts: ['  HTTPS://PRINTOS.Local/Jobs  ', '192.168.1.50:8080'],
    githubRepo: 'example/plugin',
    showFloatingWidget: false,
    finishingOptions: [{ id: 'foil', name: 'Фольга', meters: 42, mode: 'add' }],
  },
  widgetPosition: { x: 45, y: 90 },
  widgetSize: { width: 410, height: 260 },
  widgetCollapsed: true,
  widgetPinned: true,
  knives: [knife],
};

const normalizedHosts = ['printos.local', '192.168.1.50:8080'];

function asObject(raw: string): Record<string, unknown> {
  return JSON.parse(raw) as Record<string, unknown>;
}

function blobText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

beforeEach(async () => {
  await act(() => setStorageValues({
    settings: getDefaultValue('settings'),
    knives: [],
    widgetPosition: getDefaultValue('widgetPosition'),
    widgetSize: getDefaultValue('widgetSize'),
    widgetCollapsed: false,
    widgetPinned: false,
  }));
});

afterEach(() => vi.unstubAllGlobals());

it('round-trips the full bundle, normalizes hosts and keeps optional knives', () => {
  const envelope = asObject(exportSettingsBundle(data));
  expect(envelope.format).toBe('printos-helper-settings');
  expect(envelope.version).toBe(1);
  expect(typeof envelope.exportedAt).toBe('string');

  const restored = parseSettingsBundle(exportSettingsBundle(data));
  expect(restored).toEqual({
    ...data,
    settings: { ...data.settings, allowedHosts: normalizedHosts },
  });
  expect(restored.settings.showFloatingWidget).toBe(false);
  expect(restored.knives).toEqual([knife]);
});

it('defaults showFloatingWidget to true for legacy bundles without the field', () => {
  const envelope = asObject(exportSettingsBundle(data));
  const legacySettings = { ...(envelope.settings as Record<string, unknown>) };
  delete legacySettings.showFloatingWidget;
  const restored = parseSettingsBundle(JSON.stringify({ ...envelope, settings: legacySettings }));
  expect(restored.settings.showFloatingWidget).toBe(true);
});

it('omits knives when they are not requested and clamps widget size', () => {
  const withoutKnives = parseSettingsBundle(exportSettingsBundle({
    ...data,
    knives: undefined,
    widgetSize: { width: 100, height: 80 },
  }));
  expect(withoutKnives.knives).toBeUndefined();
  expect(withoutKnives.widgetSize).toEqual({ width: 230, height: 150 });
});

it('rejects invalid JSON, a foreign format and an unsupported version with clear errors', () => {
  expect(() => parseSettingsBundle('{ not json')).toThrow(/JSON/i);
  const foreign = { ...asObject(exportSettingsBundle(data)), format: 'other-tool' };
  expect(() => parseSettingsBundle(JSON.stringify(foreign))).toThrow(/резервн/i);
  const nextVersion = { ...asObject(exportSettingsBundle(data)), version: 2 };
  expect(() => parseSettingsBundle(JSON.stringify(nextVersion))).toThrow(/версия/i);
});

it('exports and imports settings through the options UI, persisting widget bounds', async () => {
  let download: Blob | undefined;
  class DownloadURL extends URL {
    static createObjectURL(blob: Blob) { download = blob; return 'blob:settings-export'; }
    static revokeObjectURL = vi.fn();
  }
  vi.stubGlobal('URL', DownloadURL);
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    expect(this.download).toBe('printos-helper-settings.json');
    expect(this.href).toBe('blob:settings-export');
  });

  await act(() => setStorageValues({
    settings: { ...data.settings, allowedHosts: normalizedHosts },
    widgetPosition: data.widgetPosition,
    widgetSize: data.widgetSize,
    widgetCollapsed: true,
    widgetPinned: true,
    knives: [knife],
  }));
  render(<GeneralSettings />);
  await screen.findByRole('heading', { name: 'Экспорт и импорт настроек' });
  fireEvent.click(screen.getByRole('checkbox', { name: 'Включить справочник ножей' }));
  fireEvent.click(screen.getByRole('button', { name: 'Выгрузить настройки' }));
  await waitFor(() => expect(click).toHaveBeenCalledOnce());
  if (!download) throw new Error('Missing settings download');
  const exported = parseSettingsBundle(await blobText(download));
  expect(exported.widgetSize).toEqual(data.widgetSize);
  expect(exported.widgetPosition).toEqual(data.widgetPosition);
  expect(exported.knives).toEqual([knife]);

  await act(() => setStorageValues({
    widgetPosition: getDefaultValue('widgetPosition'),
    widgetSize: getDefaultValue('widgetSize'),
    widgetCollapsed: false,
    widgetPinned: false,
    knives: [],
  }));
  const importRaw = exportSettingsBundle({
    ...data,
    widgetSize: { width: 120, height: 90 },
    widgetPosition: { x: 75, y: 40 },
  });
  const file = new File([importRaw], 'printos-helper-settings.json', { type: 'application/json' });
  fireEvent.change(screen.getByLabelText('Файл настроек', { selector: 'input' }), {
    target: { files: [file] },
  });
  expect(await screen.findByText('Настройки и справочник ножей загружены.')).toBeTruthy();
  expect(await getStorage('widgetSize')).toEqual({ width: 230, height: 150 });
  expect(await getStorage('widgetPosition')).toEqual({ x: 75, y: 40 });
  expect(await getStorage('widgetCollapsed')).toBe(true);
  expect(await getStorage('widgetPinned')).toBe(true);
  expect((await getStorage('settings')).allowedHosts).toEqual(normalizedHosts);
  expect((await getStorage('settings')).showFloatingWidget).toBe(false);
  expect(await getStorage('knives')).toEqual([knife]);
});
