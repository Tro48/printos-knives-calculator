import { fireEvent, waitFor, within } from '@testing-library/preact';
import { afterEach, expect, it, vi } from 'vitest';
import theme from '../src/shared/styles/theme.css?inline';
import { getDefaultValue, getStorage, setStorage } from '../src/shared/storage/storageClient';

function allowHost(allowed: boolean) {
  return setStorage('settings', {
    ...getDefaultValue('settings'), allowedHosts: allowed ? [location.host] : [],
  });
}

afterEach(async () => {
  await allowHost(false);
  await setStorage('widgetCollapsed', false);
  await setStorage('widgetPosition', getDefaultValue('widgetPosition'));
  await setStorage('widgetPinned', false);
  await setStorage('widgetSize', getDefaultValue('widgetSize'));
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

it('creates no nodes on blocked hosts and follows card visibility, replacement and revocation', async () => {
  const view = document.createElement('div');
  view.id = 'job_properties_view';
  view.style.display = 'block';
  document.body.append(view);
  const createElement = vi.spyOn(document, 'createElement');
  const host = () => document.getElementById('printos-helper-root');
  await import('../src/entries/content/main');
  expect(createElement).not.toHaveBeenCalled();
  expect(host()).toBeNull();
  createElement.mockRestore();
  await allowHost(true);
  await waitFor(() => expect(host()?.shadowRoot).toBeTruthy());
  const root = host()!.shadowRoot!;
  expect(root.querySelector('style')?.textContent).toContain('--focus-ring');
  const widget = within(root.querySelector<HTMLElement>('.widget')!);
  fireEvent.click(widget.getByRole('button', { name: /Свернуть/ }));
  await waitFor(async () => expect(await getStorage('widgetCollapsed')).toBe(true));
  expect(widget.queryByRole('tablist')).toBeNull();
  fireEvent.click(widget.getByRole('button', { name: /Переместить/ }));
  fireEvent.click(widget.getByRole('button', { name: 'Вправо' }));
  await waitFor(async () => expect((await getStorage('widgetPosition')).x).toBeGreaterThan(20));
  fireEvent.click(widget.getByRole('button', { name: 'Закрепить панель' }));
  await waitFor(async () => expect(await getStorage('widgetPinned')).toBe(true));
  await setStorage('widgetSize', { width: 520, height: 340 });
  view.style.display = 'none';
  await waitFor(() => expect(host()).toBeNull());
  view.style.display = 'block';
  await waitFor(() => expect(host()?.shadowRoot?.querySelector('[aria-label="Развернуть панель"]')).toBeTruthy());
  expect(await getStorage('widgetSize')).toEqual({ width: 520, height: 340 });
  expect(await getStorage('widgetPinned')).toBe(true);
  view.remove();
  await waitFor(() => expect(host()).toBeNull());
  document.body.append(view);
  await waitFor(() => expect(host()).toBeTruthy());
  expect(await getStorage('widgetSize')).toEqual({ width: 520, height: 340 });
  expect(await getStorage('widgetPinned')).toBe(true);
  await allowHost(false);
  await waitFor(() => expect(host()).toBeNull());
  view.remove();
});

it('auto-reads lazy imposition fields, restores the tab and writes only to the displayed job', async () => {
  await import('../src/entries/content/main');
  // A frame supplies a native jsdom Window for the adapter's YUI MouseEvents.
  const frame = document.createElement('iframe');
  document.body.append(frame);
  vi.stubGlobal('document', frame.contentDocument!);
  document.body.innerHTML = `<div id="job_properties_view" style="display:block">
    <div id="job_prob_title">Заказ_1.pdf</div>
    <ul><li class="selected"><button id="General_acc">Задание</button></li>
    <li><button id="Imposition_acc">Шаг и оттиск</button></li></ul>
    <div id="Imposition_acc_container"></div>
    <div id="QuantityBlock_body"><input value="25"></div></div>`;
  const imposition = document.getElementById('Imposition_acc_container')!;
  let currentCols = '1 x 10';
  let currentRepeat = '300 x 963.08 мм';
  document.getElementById('Imposition_acc')!.addEventListener('click', () => {
    imposition.innerHTML = `<div id="LnP_Step.Columns_value_cp">${currentCols}</div>` +
      `<div id="LnP_Preview.ActualRepeatArea.Width_value">${currentRepeat}</div>`;
  });
  document.getElementById('General_acc')!.addEventListener('click', () => imposition.replaceChildren());
  await setStorage('settings', {
    ...getDefaultValue('settings'), allowedHosts: [location.host], defaultMode: 'knives',
  });
  const root = document.getElementById('printos-helper-root')!.shadowRoot!;
  const ui = within(root.querySelector<HTMLElement>('.widget')!);
  await ui.findByRole('tab', { name: 'Калькулятор', selected: true });
  await ui.findByText(/10 ряд\. · 963,08 мм/);
  expect(imposition.childElementCount).toBe(0);
  for (const [label, value] of [['Ручьи', '15'], ['В ряду', '5'], ['Тираж (шт.)', '30000']] as const) {
    fireEvent.input(ui.getByLabelText(label), { target: { value } });
  }
  fireEvent.click(ui.getByRole('button', { name: 'Применить тираж' }));
  const quantity = document.querySelector<HTMLInputElement>('#QuantityBlock_body input')!;
  expect(quantity.value).toBe('60');
  await ui.findByText(/Тираж применён/);
  quantity.remove();
  fireEvent.click(ui.getByRole('button', { name: 'Применить тираж' }));
  currentCols = '1 x 6';
  currentRepeat = '300 x 550 мм';
  document.getElementById('job_prob_title')!.textContent = 'Заказ_2.pdf';
  quantity.value = '25';
  document.getElementById('QuantityBlock_body')!.append(quantity);
  await ui.findByText('Заказ_2.pdf');
  await ui.findByText(/6 ряд\. · 550 мм/);
  expect(quantity.value).toBe('25');
  expect(ui.getByLabelText<HTMLInputElement>('Тираж (шт.)').value).toBe('');
});

it('keeps manual read retry working when initial auto-read did not receive data', async () => {
  await import('../src/entries/content/main');
  const frame = document.createElement('iframe');
  document.body.append(frame);
  vi.stubGlobal('document', frame.contentDocument!);
  document.body.innerHTML = `<div id="job_properties_view" style="display:block">
    <div id="job_prob_title">Заказ_Retry.pdf</div>
    <ul><li class="selected"><a href="#"><div id="General_acc">Задание</div></a></li>
    <li><a href="#"><div id="Imposition_acc">Шаг и оттиск</div></a></li></ul>
    <div id="Imposition_acc_container"></div></div>`;
  let ready = false;
  const imposition = document.getElementById('Imposition_acc_container')!;
  document.getElementById('Imposition_acc')!.closest('a')!.addEventListener('click', (event) => {
    event.preventDefault();
    if (!ready) return;
    imposition.innerHTML = '<div id="LnP_Step.Columns_value_cp">1 x 8</div>' +
      '<div id="LnP_Preview.ActualRepeatArea.Width_value">300 x 812.5 мм</div>';
  });
  await setStorage('settings', {
    ...getDefaultValue('settings'), allowedHosts: [location.host], defaultMode: 'calculator',
  });
  const root = document.getElementById('printos-helper-root')!.shadowRoot!;
  const ui = within(root.querySelector<HTMLElement>('.widget')!);
  ready = true;
  fireEvent.click(await ui.findByRole('button', { name: /Счит/ }));
  await ui.findByText(/8 ряд\. · 812,5 мм/);
});

it('honors showFloatingWidget on allowed hosts and mounts or removes the widget reactively', async () => {
  await import('../src/entries/content/main');
  const view = document.createElement('div');
  view.id = 'job_properties_view';
  view.style.display = 'block';
  document.body.append(view);
  const host = () => document.getElementById('printos-helper-root');
  const setWidget = (showFloatingWidget: boolean) => setStorage('settings', {
    ...getDefaultValue('settings'), allowedHosts: [location.host], showFloatingWidget,
  });
  await setWidget(false);
  await new Promise((resolve) => setTimeout(resolve, 200));
  expect(host()).toBeNull();
  await setWidget(true);
  await waitFor(() => expect(host()?.shadowRoot).toBeTruthy());
  await setWidget(false);
  await waitFor(() => expect(host()).toBeNull());
  view.remove();
});

it('ships the graphite and slate-blue themes in the content stylesheet', () => {
  const [light, dark] = theme.split(/@media\s*\(prefers-color-scheme:\s*dark\)/);
  for (const [palette, tokens] of [
    [light, { bg: '#f3f4f6', 'surface-muted': '#e8eaef', accent: '#2563eb' }],
    [dark, { bg: '#18191c', surface: '#202226', 'surface-muted': '#2b2e35', accent: '#6aa6ff', success: '#8bbaff' }],
  ] as const) {
    for (const [token, color] of Object.entries(tokens)) {
      expect(palette).toMatch(new RegExp(`--${token}:\\s*${color}\\b`));
    }
  }
  expect(theme).not.toMatch(/#(?:006653|1d2d29|88e6c9)\b/i);
});
