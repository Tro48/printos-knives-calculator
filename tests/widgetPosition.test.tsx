import { act, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, expect, it, vi } from 'vitest';
import { FloatingWidget } from '../src/entries/content/FloatingWidget';
import { getStorage } from '../src/shared/storage/storageClient';

const pointerProperties = ['onpointerdown', 'onpointermove', 'onpointerup'];
afterEach(() => {
  vi.unstubAllGlobals();
  for (const type of pointerProperties) Reflect.deleteProperty(HTMLElement.prototype, type);
});

it('clamps a drag to a wide viewport and repositions after narrowing or content growth', async () => {
  let width = 380;
  let height = 210;
  vi.stubGlobal('innerWidth', 1280);
  vi.stubGlobal('innerHeight', 800);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect')
    .mockImplementation(() => new DOMRect(0, 0, width, height));
  let resize: (() => void) | undefined;
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: () => void) { resize = callback; }
    observe() {}
    disconnect() {}
  });
  // jsdom 26 lacks the native pointer-event properties used for feature detection.
  for (const type of pointerProperties) {
    Object.defineProperty(HTMLElement.prototype, type, { configurable: true, value: null });
  }
  render(<FloatingWidget snapshot={null} />);
  const header = screen.getByRole('heading', { name: 'PrintOS Помощник' });
  const widget = header.closest<HTMLElement>('.widget')!;
  widget.setPointerCapture = vi.fn();
  function pointer(type: string, x: number, y: number) {
    const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y });
    Object.defineProperty(event, 'pointerId', { value: 1 });
    fireEvent(header, event);
  }
  pointer('pointerdown', 30, 30);
  pointer('pointermove', 1400, 700);
  expect(widget.style.left).toBe('900px');
  expect(widget.style.top).toBe('590px');
  pointer('pointerup', 1400, 700);
  await waitFor(async () => expect(await getStorage('widgetPosition')).toEqual({ x: 900, y: 590 }));
  vi.stubGlobal('innerWidth', 320);
  vi.stubGlobal('innerHeight', 540);
  width = 320;
  fireEvent(window, new Event('resize'));
  expect(widget.style.left).toBe('0px');
  expect(widget.style.top).toBe('330px');
  height = 540;
  act(() => resize?.());
  expect(widget.style.top).toBe('0px');
});
