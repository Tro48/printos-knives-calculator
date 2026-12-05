import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, expect, it, vi } from 'vitest';
import { AppPanel } from '../src/entries/AppPanel';
import { UpdateBanner } from '../src/features/updater/UpdateBanner';
import { ErrorBoundary } from '../src/shared/ui/ErrorBoundary';
import { getDefaultValue, getStorage, setStorage, subscribeToStorage } from '../src/shared/storage/storageClient';
import { DEFAULT_UPDATE_STATE } from '../src/shared/types/updater';

afterEach(async () => {
  for (const key of ['knives', 'recentKnifeIds', 'settings'] as const) {
    await act(() => setStorage(key, getDefaultValue(key)));
  }
});

it('cleans the actual input, records a selection once and reopens a recent knife', async () => {
  await setStorage('knives', [
    { id: 'one', name: 'HP-0055', streams: '3+3', shape: 'круг' },
    { id: 'two', name: '1282', streams: '2' },
    { id: 'three', name: '1282 (комплект)', streams: '6' },
  ]);
  const changes = vi.fn();
  const stop = subscribeToStorage('recentKnifeIds', changes);
  try {
    render(<AppPanel />);
    const input = await screen.findByRole<HTMLInputElement>('searchbox', { name: 'Номер ножа' });
    expect(input.placeholder).toBe('Номер ножа (например, 0055)');
    expect(screen.queryByRole('heading', { name: /Справочник ножей|Недавние ножи/ })).toBeNull();
    const status = screen.getByRole('status');
    await waitFor(() => expect(status.classList.contains('sr-only')).toBe(true));
    fireEvent.input(input, { target: { value: 'HP-0055' } });
    await screen.findByText('3+3');
    expect(status.classList.contains('sr-only')).toBe(true);
    fireEvent.input(input, { target: { value: '0055xyz' } });
    expect(input.value).toBe('0055');
    await waitFor(() => expect(changes).toHaveBeenCalledTimes(1));
    fireEvent.input(input, { target: { value: '1282' } });
    expect(status.classList.contains('sr-only')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: '1282 (комплект)' }));
    await screen.findByText('6', { selector: 'dd' });
    expect(await getStorage('recentKnifeIds')).toEqual(['three', 'one']);
    fireEvent.click(screen.getByRole('button', { name: /Очистить/ }));
    expect(document.activeElement).toBe(input);
    fireEvent.input(input, { target: { value: '999' } });
    expect(status.textContent).toMatch(/ничего не найдено/i);
    expect(status.classList.contains('sr-only')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'HP-0055' }));
    expect(await screen.findByText('3+3')).toBeTruthy();
    expect(await getStorage('recentKnifeIds')).toEqual(['one', 'three']);
  } finally {
    stop();
  }
});

it('moves keyboard focus with the tab and follows enabled modes in storage', async () => {
  render(<AppPanel />);
  const tabs = await screen.findByRole('tablist', { name: 'Режим работы' });
  const knives = within(tabs).getByRole('tab', { name: 'Ножи', selected: true });
  const calculator = within(tabs).getByRole('tab', { name: 'Калькулятор' });
  expect(tabs.parentElement?.tagName).toBe('HEADER');
  expect(tabs.nextElementSibling).toBe(screen.getByRole('button', { name: 'Настройки' }));
  for (const tab of [knives, calculator]) {
    expect(tab.title).toBe(tab.getAttribute('aria-label'));
    expect(tab.textContent).toBe('');
    expect(tab.querySelector('svg')?.getAttribute('width')).toBe('18');
  }
  knives.focus();
  fireEvent.keyDown(knives, { key: 'ArrowLeft' });
  expect(document.activeElement).toBe(calculator);
  fireEvent.keyDown(calculator, { key: 'ArrowRight' });
  expect(document.activeElement).toBe(knives);
  fireEvent.keyDown(knives, { key: 'End' });
  expect(calculator.classList.contains('button--active')).toBe(true);
  expect([knives.tabIndex, calculator.tabIndex]).toEqual([-1, 0]);
  expect(screen.getByRole('tabpanel', { name: 'Калькулятор' }).id).toBe(calculator.getAttribute('aria-controls'));
  expect(screen.getByText(/странице задания PrintOS/i)).toBeTruthy();
  fireEvent.keyDown(calculator, { key: 'Home' });
  expect(document.activeElement).toBe(knives);
  await act(() => setStorage('settings', {
    ...getDefaultValue('settings'), enabledModes: { knives: true, calculator: false },
  }));
  await waitFor(() => expect(screen.queryByRole('tablist')).toBeNull());
  expect(screen.getByRole('searchbox')).toBeTruthy();
});

it('uses the preferred enabled mode until the operator chooses another tab', async () => {
  const { rerender } = render(<AppPanel preferredMode="calculator" />);
  await screen.findByRole('tab', { name: 'Калькулятор', selected: true });
  fireEvent.click(screen.getByRole('tab', { name: 'Ножи' }));
  rerender(<AppPanel preferredMode="calculator" collapsed />);
  expect(screen.queryByRole('tablist', { hidden: true })).toBeNull();
  rerender(<AppPanel preferredMode="calculator" />);
  expect(screen.getByRole('tabpanel', { name: 'Ножи' })).toBeTruthy();
});

it('opens knives when the preferred calculator is disabled', async () => {
  await setStorage('settings', {
    ...getDefaultValue('settings'), enabledModes: { calculator: false, knives: true },
  });
  render(<AppPanel preferredMode="calculator" />);
  await screen.findByRole('searchbox', { name: 'Номер ножа' });
  expect(screen.queryByRole('tablist')).toBeNull();
});

it('links to the available version and reloads on demand', () => {
  const onReload = vi.fn();
  const { rerender } = render(<UpdateBanner updateState={DEFAULT_UPDATE_STATE} onReload={onReload} />);
  expect(screen.queryByRole('link')).toBeNull();
  const releaseUrl = 'https://github.com/example/plugin/releases/tag/v2.0.0';
  rerender(<UpdateBanner updateState={{
    ...DEFAULT_UPDATE_STATE, latestVersion: 'v2.0.0', releaseUrl, hasUpdate: true,
  }} onReload={onReload} />);
  expect(screen.getByText('Доступно обновление v2.0.0')).toBeTruthy();
  expect(screen.getByRole('link').getAttribute('href')).toBe(releaseUrl);
  fireEvent.click(screen.getByRole('button', { name: 'Перезагрузить плагин' }));
  expect(onReload).toHaveBeenCalledOnce();
});

it('restarts a failed panel without reloading the surrounding page', () => {
  let broken = true;
  function Child() {
    if (broken) throw new Error('Render failed');
    return <p>Панель готова</p>;
  }
  render(<ErrorBoundary><Child /></ErrorBoundary>);
  expect(screen.getByRole('alert')).toBeTruthy();
  broken = false;
  fireEvent.click(screen.getByRole('button', { name: 'Перезагрузить панель' }));
  expect(screen.getByText('Панель готова')).toBeTruthy();
});

it('opens settings directly in the popup and through messaging in the content script', async () => {
  const openOptionsPage = vi.fn().mockResolvedValue(undefined);
  const sendMessage = vi.fn().mockResolvedValue(true);
  try {
    vi.stubGlobal('chrome', { runtime: { openOptionsPage, sendMessage } });
    render(<AppPanel />);
    await screen.findByRole('searchbox');
    const settings = screen.getByRole('button', { name: 'Настройки' });
    fireEvent.click(settings);
    expect(openOptionsPage).toHaveBeenCalledOnce();
    vi.stubGlobal('chrome', { runtime: { sendMessage } });
    fireEvent.click(settings);
    expect(sendMessage).toHaveBeenCalledWith({ action: 'openOptionsPage' });
  } finally {
    vi.unstubAllGlobals();
  }
});
