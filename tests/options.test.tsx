import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GeneralSettings } from '../src/features/settings/GeneralSettings';
import { KnivesTableEditor } from '../src/features/settings/KnivesTableEditor';
import { getDefaultValue, getStorage, setStorage } from '../src/shared/storage/storageClient';
import type { KnifeRecord } from '../src/shared/types/knife';

const knife: KnifeRecord = {
  id: 'custom', name: 'НР-0055; "тест"', streams: '6+6', shape: 'круг', size: '19,5×19,5',
  codesPerSheet: '50', codes500mDia280: '100', codes1StreamDia280: '25',
  codes1kmDia380: '200', codes1StreamDia380: '50',
};
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const type = (field: HTMLElement, value: string) => fireEvent.input(field, { target: { value } });

beforeEach(async () => {
  await setStorage('settings', getDefaultValue('settings'));
  await setStorage('updateState', getDefaultValue('updateState'));
  await setStorage('knives', []);
});

afterEach(() => vi.unstubAllGlobals());

it('persists enabled modes and the preferred view and explains how to recover when both are off', async () => {
  render(<GeneralSettings />);
  const knives = await screen.findByRole('checkbox', { name: 'Информация о ноже' });
  const calculator = screen.getByRole('checkbox', { name: 'Умный калькулятор' });
  const preferred = screen.getByLabelText('Режим по умолчанию при открытии');
  fireEvent.change(preferred, { target: { value: 'calculator' } });
  expect((await getStorage('settings')).defaultMode).toBe('calculator');
  fireEvent.click(knives);
  fireEvent.click(calculator);
  expect((await getStorage('settings')).enabledModes).toEqual({ knives: false, calculator: false });
  expect(screen.getByRole('alert').textContent).toMatch(/оба режима отключены/i);
  fireEvent.click(calculator);
  expect(screen.queryByRole('alert')).toBeNull();
  expect((await getStorage('settings')).enabledModes.calculator).toBe(true);
});

it('normalizes hostnames and IPs with ports, refuses empty and duplicate entries, and removes one host', async () => {
  render(<GeneralSettings />);
  const host = await screen.findByLabelText('Домен или IP-адрес');
  const add = button('Добавить');
  fireEvent.click(add);
  expect(host.getAttribute('aria-invalid')).toBe('true');
  type(host, '  HTTPS://PRINTOS.Local/Jobs  ');
  fireEvent.click(add);
  type(host, 'printos.local');
  fireEvent.click(add);
  expect(screen.getByRole('alert').textContent).toMatch(/уже/i);
  type(host, '192.168.1.50:8080');
  fireEvent.click(add);
  expect((await getStorage('settings')).allowedHosts).toEqual(['printos.local', '192.168.1.50:8080']);
  fireEvent.click(button('Удалить printos.local'));
  expect((await getStorage('settings')).allowedHosts).toEqual(['192.168.1.50:8080']);
});

it('validates both required fields, saves all edits under the same id and keeps an empty catalog on reopening', async () => {
  // jsdom lacks native modal methods. The browser supplies focus containment and background inertness.
  vi.stubGlobal('HTMLDialogElement', window.HTMLDialogElement);
  const prototype = HTMLDialogElement.prototype;
  const showModal = Object.getOwnPropertyDescriptor(prototype, 'showModal');
  const close = Object.getOwnPropertyDescriptor(prototype, 'close');
  Object.defineProperties(prototype, {
    showModal: { configurable: true, value(this: HTMLDialogElement) { this.open = true; } },
    close: { configurable: true, value(this: HTMLDialogElement) { this.open = false; } },
  });
  try {
    const view = render(<KnivesTableEditor />);
    const add = await screen.findByRole('button', { name: 'Добавить нож' });
    add.focus();
    fireEvent.click(add);
    const dialog = within(screen.getByRole('dialog', { name: 'Добавить нож' }));
    const name = dialog.getByRole('textbox', { name: /^НОЖ/ });
    const streams = dialog.getByRole('textbox', { name: /^Количество ручьев/ });
    expect(document.activeElement).toBe(name);
    fireEvent.click(button('Сохранить'));
    expect(name.getAttribute('aria-invalid')).toBe('true');
    expect(streams.getAttribute('aria-invalid')).toBe('true');
    expect(await getStorage('knives')).toEqual([]);
    type(name, 'HP-42');
    type(streams, '6+6');
    type(dialog.getByLabelText('Форма стикера'), 'круг');
    fireEvent.click(button('Сохранить'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(add);
    const [saved] = await getStorage('knives');
    expect(saved).toMatchObject({ name: 'HP-42', streams: '6+6', shape: 'круг' });
    const edit = button('Редактировать HP-42');
    edit.focus();
    fireEvent.click(edit);
    type(screen.getByLabelText(/^НОЖ/), 'Черновик');
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(document.activeElement).toBe(edit);
    expect(await getStorage('knives')).toEqual([saved]);
    fireEvent.click(edit);
    type(screen.getByLabelText(/^НОЖ/), 'HP-43');
    fireEvent.click(button('Сохранить'));
    await screen.findByRole('button', { name: 'Удалить HP-43' });
    expect(await getStorage('knives')).toEqual([{ ...saved, name: 'HP-43' }]);
    fireEvent.click(button('Удалить HP-43'));
    fireEvent.click(button('Подтвердить удаление'));
    expect(await getStorage('knives')).toEqual([]);
    view.unmount();
    render(<KnivesTableEditor />);
    expect(await screen.findByText(/справочник пуст/i)).toBeTruthy();
  } finally {
    if (showModal) Object.defineProperty(prototype, 'showModal', showModal);
    else Reflect.deleteProperty(prototype, 'showModal');
    if (close) Object.defineProperty(prototype, 'close', close);
    else Reflect.deleteProperty(prototype, 'close');
  }
});

it('downloads all CSV columns with a BOM and imports that file only after confirmation', async () => {
  await setStorage('knives', [knife]);
  let download: Blob | undefined;
  class DownloadURL extends URL {
    static createObjectURL(blob: Blob) { download = blob; return 'blob:options-export'; }
    static revokeObjectURL = vi.fn();
  }
  vi.stubGlobal('URL', DownloadURL);
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    expect(this.download).toBe('knives.csv');
    expect(this.href).toBe('blob:options-export');
  });
  render(<KnivesTableEditor />);
  await screen.findByRole('rowheader', { name: knife.name });
  fireEvent.click(button('Экспорт CSV'));
  expect(click).toHaveBeenCalledOnce();
  if (!download) throw new Error('Missing CSV download');
  const bytes = await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(download!);
  });
  expect([...new Uint8Array(bytes).slice(0, 3)]).toEqual([239, 187, 191]);
  const file = new File([bytes], 'knives.csv', { type: 'text/csv' });
  await act(() => setStorage('knives', [{ id: 'old', name: 'Старый нож', streams: '1' }]));
  const upload = screen.getByLabelText('Импорт CSV', { selector: 'input' });
  fireEvent.change(upload, { target: { files: [file] } });
  const replace = await screen.findByRole('button', { name: 'Заменить справочник' });
  expect((await getStorage('knives'))[0]?.id).toBe('old');
  fireEvent.click(replace);
  expect(await screen.findByText(/импортировано ножей: 1/i)).toBeTruthy();
  const stored = await getStorage('knives');
  expect(stored).toHaveLength(1);
  expect(stored[0]).toEqual({ ...knife, id: expect.any(String) });
});

it('preserves records on an empty import, filters by name, digits and streams, and confirms clearing', async () => {
  await setStorage('knives', [knife]);
  render(<KnivesTableEditor />);
  const filter = await screen.findByRole('searchbox');
  for (const query of ['тест', '00055', '6+6']) {
    type(filter, query);
    expect(screen.getByRole('rowheader', { name: knife.name })).toBeTruthy();
  }
  type(filter, 'нет такого ножа');
  expect(screen.getByText(/ничего не найдено/i)).toBeTruthy();
  const upload = screen.getByLabelText('Импорт CSV', { selector: 'input' });
  fireEvent.change(upload, { target: { files: [new File([''], 'empty.csv')] } });
  expect((await screen.findByRole('alert')).textContent).toMatch(/CSV/i);
  expect(await getStorage('knives')).toEqual([knife]);
  fireEvent.click(button('Очистить список'));
  fireEvent.click(button('Отмена'));
  expect(await getStorage('knives')).toEqual([knife]);
  fireEvent.click(button('Очистить список'));
  fireEvent.click(button('Очистить справочник'));
  expect(await getStorage('knives')).toEqual([]);
  expect((button('Очистить список') as HTMLButtonElement).disabled).toBe(true);
});

it('saves the repository before asking the background to check and displays the persisted release', async () => {
  const result = { ...getDefaultValue('updateState'), currentVersion: '2.0.0', hasUpdate: true,
    latestVersion: 'v3.0.0', checkedAt: Date.now(), releaseUrl: 'https://github.com/example/plugin/releases' };
  const sendMessage = vi.fn(async () => {
    expect((await getStorage('settings')).githubRepo).toBe('example/plugin');
    await setStorage('updateState', result);
    return result;
  });
  vi.stubGlobal('chrome', { runtime: { getManifest: () => ({ version: '2.0.0' }), sendMessage } });
  render(<GeneralSettings />);
  const repo = await screen.findByLabelText(/репозиторий GitHub/i);
  type(repo, 'example/plugin');
  fireEvent.click(button('Проверить обновления'));
  expect(await screen.findByText('Доступно обновление v3.0.0')).toBeTruthy();
  expect(sendMessage).toHaveBeenCalledWith({ action: 'checkUpdates' });
  expect(await getStorage('updateState')).toEqual(result);
  expect(screen.getByText('2.0.0')).toBeTruthy();
  expect(document.querySelector('time')?.dateTime).toBe(new Date(result.checkedAt).toISOString());
});

it('validates the repository and retries a failed release lookup through the direct fallback', async () => {
  const request = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({
    ok: true, json: async () => ({ tag_name: 'v1.0.0' }),
  });
  vi.stubGlobal('fetch', request);
  vi.stubGlobal('chrome', { runtime: { sendMessage: vi.fn().mockRejectedValue(new Error('unavailable')) } });
  render(<GeneralSettings />);
  const repo = await screen.findByLabelText(/репозиторий GitHub/i);
  type(repo, 'bad repo');
  fireEvent.click(button('Проверить обновления'));
  expect(repo.getAttribute('aria-invalid')).toBe('true');
  expect(request).not.toHaveBeenCalled();
  type(repo, 'example/plugin');
  fireEvent.click(button('Проверить обновления'));
  expect((await screen.findByRole('alert')).textContent).toMatch(/не удалось/i);
  expect((await getStorage('updateState')).checkedAt).toEqual(expect.any(Number));
  fireEvent.click(button('Проверить обновления'));
  expect(await screen.findByText(/установлена актуальная версия/i)).toBeTruthy();
  expect((await getStorage('updateState')).latestVersion).toBe('v1.0.0');
});

it('persists whether the floating widget is shown on PrintOS pages', async () => {
  render(<GeneralSettings />);
  const toggle = await screen.findByRole('checkbox', { name: 'Показывать виджет на странице PrintOS' });
  expect((toggle as HTMLInputElement).checked).toBe(true);
  fireEvent.click(toggle);
  expect((await getStorage('settings')).showFloatingWidget).toBe(false);
  fireEvent.click(toggle);
  expect((await getStorage('settings')).showFloatingWidget).toBe(true);
});

it('persists a custom finishing option and removes one of the defaults', async () => {
  render(<GeneralSettings />);
  const name = await screen.findByLabelText('Название');
  const meters = screen.getByLabelText('Метры');
  const mode = screen.getByLabelText('Тип');
  type(name, 'Тиснение');
  type(meters, '45');
  fireEvent.change(mode, { target: { value: 'min_allowance' } });
  fireEvent.click(button('Добавить отделку'));
  expect(await screen.findByRole('button', { name: 'Удалить Тиснение' })).toBeTruthy();
  await waitFor(async () => {
    expect((await getStorage('settings')).finishingOptions).toContainEqual({
      id: expect.any(String), name: 'Тиснение', meters: 45, mode: 'min_allowance',
    });
  });
  fireEvent.click(button('Удалить 3D отделка'));
  await waitFor(async () => {
    const options = (await getStorage('settings')).finishingOptions;
    expect(options.map((option) => option.name)).not.toContain('3D отделка');
    expect(options).toContainEqual(expect.objectContaining({ name: 'Тиснение' }));
  });
});

it('leaves an empty finishing list after deleting every option without restoring defaults', async () => {
  render(<GeneralSettings />);
  await screen.findByLabelText('Название');
  for (const name of ['Матовая ламинация', '3D отделка', 'СЦО']) {
    fireEvent.click(button(`Удалить ${name}`));
    await waitFor(() => expect(screen.queryByRole('button', { name: `Удалить ${name}` })).toBeNull());
  }
  expect(await screen.findByText('Список отделок пуст.')).toBeTruthy();
  await waitFor(async () => {
    expect((await getStorage('settings')).finishingOptions).toEqual([]);
  });
  expect((await getStorage('settings')).finishingOptions).toEqual([]);
  expect(button('Сбросить отделки')).toBeTruthy();
});
