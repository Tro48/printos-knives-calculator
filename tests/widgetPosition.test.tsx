import { act, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FloatingWidget } from '../src/entries/content/FloatingWidget';
import { getDefaultValue, getStorage, setStorage } from '../src/shared/storage/storageClient';

const pointerProperties = ['onpointerdown', 'onpointermove', 'onpointerup', 'onpointercancel'];
const position = { x: 100, y: 80 };
const size = { width: 320, height: 320 };

beforeEach(async () => {
  vi.stubGlobal('innerWidth', 1000);
  vi.stubGlobal('innerHeight', 800);
  // Preact uses native event properties to choose the pointer event name.
  for (const type of pointerProperties) {
    Object.defineProperty(HTMLElement.prototype, type, { configurable: true, value: null });
  }
  await setStorage('widgetPosition', position);
});

afterEach(async () => {
  for (const key of ['widgetPosition', 'widgetSize', 'widgetPinned', 'widgetCollapsed'] as const) {
    await act(() => setStorage(key, getDefaultValue(key)));
  }
  vi.unstubAllGlobals();
  for (const type of pointerProperties) Reflect.deleteProperty(HTMLElement.prototype, type);
});

async function openWidget() {
  render(<FloatingWidget snapshot={null} />);
  const header = screen.getByRole('heading', { name: 'PrintOS Помощник' });
  const widget = header.closest<HTMLElement>('.widget')!;
  widget.setPointerCapture = vi.fn();
  await waitFor(() => expect(widget.style.left).toBe('100px'));
  return { header, widget };
}

function pointer(element: Element, type: string, x: number, y: number) {
  const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y });
  Object.defineProperty(event, 'pointerId', { value: 1 });
  fireEvent(element, event);
}

function bounds(widget: HTMLElement) {
  const { left, top, width, height } = widget.style;
  return [left, top, width, height].map(parseFloat);
}

it.each([
  ['n', [100, 100, 320, 300]], ['s', [100, 80, 320, 340]],
  ['e', [100, 80, 350, 320]], ['w', [130, 80, 290, 320]],
  ['ne', [100, 100, 350, 300]], ['nw', [130, 100, 290, 300]],
  ['se', [100, 80, 350, 340]], ['sw', [130, 80, 290, 340]],
] as const)('resizes from %s, anchors the other edges and saves on release', async (edge, [x, y, width, height]) => {
  const { widget } = await openWidget();
  const handle = widget.querySelector(`[data-resize="${edge}"]`)!;
  expect(handle).toBeTruthy();
  pointer(handle, 'pointerdown', 200, 150);
  pointer(widget, 'pointermove', 230, 170);
  expect(bounds(widget)).toEqual([x, y, width, height]);
  expect(await getStorage('widgetPosition')).toEqual(position);
  expect(await getStorage('widgetSize')).toEqual(size);
  pointer(widget, 'pointerup', 230, 170);
  await waitFor(async () => {
    expect(await getStorage('widgetPosition')).toEqual({ x, y });
    expect(await getStorage('widgetSize')).toEqual({ width, height });
  });
});

it('clamps dragging and size to the viewport, including when the viewport shrinks', async () => {
  const { header, widget } = await openWidget();
  pointer(header, 'pointerdown', 110, 90);
  pointer(widget, 'pointermove', 1500, 900);
  expect(bounds(widget)).toEqual([680, 480, 320, 320]);
  pointer(widget, 'pointerup', 1500, 900);
  await waitFor(async () => expect(await getStorage('widgetPosition')).toEqual({ x: 680, y: 480 }));
  vi.stubGlobal('innerWidth', 300);
  vi.stubGlobal('innerHeight', 300);
  fireEvent(window, new Event('resize'));
  expect(bounds(widget)).toEqual([16, 16, 284, 284]);
});

it('clamps resizing at the minimum, viewport edges and width cap, and discards cancellation', async () => {
  const { widget } = await openWidget();
  const corner = widget.querySelector('[data-resize="nw"]')!;
  pointer(corner, 'pointerdown', 100, 80);
  pointer(widget, 'pointermove', 1000, 900);
  expect(bounds(widget)).toEqual([190, 250, 230, 150]);
  pointer(widget, 'pointermove', -1000, -900);
  expect(bounds(widget)).toEqual([0, 0, 420, 400]);
  pointer(widget, 'pointercancel', 0, 0);
  expect(bounds(widget)).toEqual([100, 80, 320, 320]);
  vi.stubGlobal('innerWidth', 1200);
  fireEvent(window, new Event('resize'));
  pointer(widget.querySelector('[data-resize="se"]')!, 'pointerdown', 420, 400);
  pointer(widget, 'pointerup', 1800, 1200);
  await waitFor(() => expect(bounds(widget)).toEqual([100, 80, 960, 720]));
});

it('locks header drags when pinned, allows explicit docking, then unlocks', async () => {
  const { header, widget } = await openWidget();
  fireEvent.click(screen.getByRole('button', { name: 'Закрепить панель' }));
  expect(screen.getByRole('button', { name: 'Открепить панель', pressed: true })).toBeTruthy();
  expect(await getStorage('widgetPinned')).toBe(true);
  pointer(header, 'pointerdown', 100, 80);
  pointer(widget, 'pointerup', 300, 200);
  expect(widget.setPointerCapture).not.toHaveBeenCalled();
  expect(await getStorage('widgetPosition')).toEqual(position);
  fireEvent.click(screen.getByRole('button', { name: 'Переместить панель', expanded: false }));
  fireEvent.click(screen.getByRole('button', { name: 'Закрепить в правом верхнем углу' }));
  expect(await getStorage('widgetPosition')).toEqual({ x: 668, y: 12 });
  fireEvent.click(screen.getByRole('button', { name: 'Открепить панель' }));
  pointer(header, 'pointerdown', 700, 20);
  pointer(widget, 'pointerup', 690, 40);
  expect(await getStorage('widgetPosition')).toEqual({ x: 658, y: 32 });
});

it('measures the collapsed pill for docking and growth, and restores the expanded size', async () => {
  let width = 120;
  let resize: (() => void) | undefined;
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect')
    .mockImplementation(() => new DOMRect(0, 0, width, 40));
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: () => void) { resize = callback; }
    observe() {}
    disconnect() {}
  });
  const { widget } = await openWidget();
  fireEvent.click(screen.getByRole('button', { name: 'Свернуть панель' }));
  expect(widget.style.width).toBe('');
  expect(widget.style.height).toBe('');
  expect(widget.querySelector('[data-resize]')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Переместить панель' }));
  fireEvent.click(screen.getByRole('button', { name: 'Закрепить в правом нижнем углу' }));
  expect([widget.style.left, widget.style.top]).toEqual(['868px', '748px']);
  width = 180;
  act(() => resize?.());
  expect(widget.style.left).toBe('820px');
  fireEvent.click(screen.getByRole('button', { name: 'Развернуть панель' }));
  expect(bounds(widget)).toEqual([680, 480, 320, 320]);
});

it('restores saved pin and bounds, and commits slider changes inside the viewport', async () => {
  await setStorage('widgetPinned', true);
  await setStorage('widgetSize', { width: 560, height: 315 });
  const { widget } = await openWidget();
  expect(bounds(widget)).toEqual([100, 80, 560, 315]);
  expect(screen.getByRole('button', { name: 'Открепить панель', pressed: true })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Переместить панель' }));
  const width = screen.getByRole<HTMLInputElement>('slider', { name: 'Ширина' });
  const height = screen.getByRole<HTMLInputElement>('slider', { name: 'Высота' });
  expect([width.min, width.max, height.min, height.max]).toEqual(['230', '960', '150', '784']);
  width.focus();
  fireEvent.input(width, { target: { value: '740' } });
  expect(bounds(widget)).toEqual([100, 80, 740, 315]);
  fireEvent.change(width);
  expect(await getStorage('widgetSize')).toEqual({ width: 740, height: 315 });
  expect(document.activeElement).toBe(width);
  fireEvent.input(height, { target: { value: '760' } });
  fireEvent.change(height);
  expect(await getStorage('widgetSize')).toEqual({ width: 740, height: 760 });
  expect(await getStorage('widgetPosition')).toEqual({ x: 100, y: 40 });
});

it('cancels a header drag if pinning changes while the pointer is down', async () => {
  const { header, widget } = await openWidget();
  pointer(header, 'pointerdown', 110, 90);
  pointer(widget, 'pointermove', 220, 180);
  await act(() => setStorage('widgetPinned', true));
  pointer(widget, 'pointerup', 330, 270);
  expect(bounds(widget)).toEqual([100, 80, 320, 320]);
  expect(await getStorage('widgetPosition')).toEqual(position);
});

it('recovers a rejected bounds write and saves both values together on retry', async () => {
  const { widget } = await openWidget();
  const set = vi.fn().mockRejectedValueOnce(new Error('Storage unavailable')).mockResolvedValue(undefined);
  vi.stubGlobal('chrome', { storage: { local: { set } } });
  const corner = widget.querySelector('[data-resize="nw"]')!;
  pointer(corner, 'pointerdown', 100, 80);
  pointer(widget, 'pointerup', 110, 100);
  await screen.findByRole('alert');
  expect(bounds(widget)).toEqual([100, 80, 320, 320]);
  pointer(corner, 'pointerdown', 100, 80);
  pointer(widget, 'pointerup', 110, 100);
  expect(set).toHaveBeenLastCalledWith({ widgetPosition: { x: 110, y: 100 }, widgetSize: { width: 310, height: 300 } });
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  expect(bounds(widget)).toEqual([110, 100, 310, 300]);
});
