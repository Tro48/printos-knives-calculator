import { fireEvent, render, screen } from '@testing-library/preact';
import { describe, expect, it, vi } from 'vitest';
import {
  ImpositionPreviewModal,
  MAX_PREVIEW_SCALE,
  MIN_PREVIEW_SCALE,
  zoomAtPoint,
} from '../src/features/calculator/ImpositionPreviewModal';

describe('zoomAtPoint', () => {
  const rect = { left: 100, top: 50, width: 800, height: 600 };

  it('zooms in and out along X and Y keeping the cursor point stationary', () => {
    const start = { scale: 1, x: 0, y: 0 };
    const cursor = { clientX: 650, clientY: 200 }; // mx = 150, my = -150
    const zoomedIn = zoomAtPoint(start, { deltaY: -100, ...cursor, rect });

    expect(zoomedIn.scale).toBeGreaterThan(1);
    expect(zoomedIn.x).toBeCloseTo(150 * (1 - zoomedIn.scale), 6);
    expect(zoomedIn.y).toBeCloseTo(-150 * (1 - zoomedIn.scale), 6);

    const zoomedBack = zoomAtPoint(zoomedIn, { deltaY: 100, ...cursor, rect });
    expect(zoomedBack.scale).toBeCloseTo(1, 6);
    expect(zoomedBack.x).toBeCloseTo(0, 6);
    expect(zoomedBack.y).toBeCloseTo(0, 6);
  });

  it('clamps scale to [MIN_PREVIEW_SCALE, MAX_PREVIEW_SCALE] and ignores zero delta', () => {
    expect(zoomAtPoint({ scale: 1, x: 10, y: -10 }, { deltaY: 0, clientX: 0, clientY: 0, rect })).toEqual({
      scale: 1,
      x: 10,
      y: -10,
    });
    expect(zoomAtPoint({ scale: MAX_PREVIEW_SCALE, x: 0, y: 0 }, { deltaY: -120, clientX: 0, clientY: 0, rect }).scale).toBe(
      MAX_PREVIEW_SCALE,
    );
    expect(zoomAtPoint({ scale: MIN_PREVIEW_SCALE, x: 0, y: 0 }, { deltaY: 120, clientX: 0, clientY: 0, rect }).scale).toBe(
      MIN_PREVIEW_SCALE,
    );
  });
});

describe('ImpositionPreviewModal', () => {
  it('zooms on wheel relative to cursor, resets on button click, and closes on backdrop or Escape', () => {
    const onClose = vi.fn();
    render(<ImpositionPreviewModal imageUrl="/prodflow/rest/jobs/1/imppreview?thumbnail=true" jobName="87853.pdf" onClose={onClose} />);

    const dialog = screen.getByRole('dialog', { name: 'Просмотр оттиска' });
    const img = screen.getByAltText<HTMLImageElement>('Оттиск 87853.pdf');
    expect(img.getAttribute('src')).toBe('/prodflow/rest/jobs/1/imppreview?thumbnail=true');
    expect(screen.getByRole('status').textContent).toMatch(/Загрузка/);

    fireEvent.load(img);
    expect(screen.queryByRole('status')).toBeNull();

    const viewport = img.parentElement!;
    vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 0, width: 600, height: 400, right: 600, bottom: 400, x: 0, y: 0, toJSON: () => ({}),
    });

    fireEvent.wheel(viewport, { deltaY: -100, clientX: 450, clientY: 100 });
    expect(screen.getByText(/128%|129%/)).toBeTruthy();
    expect(img.style.transform).toContain('translate(');
    expect(img.style.transform).toContain('scale(');

    fireEvent.wheel(viewport, { deltaY: 200, clientX: 450, clientY: 100 });
    expect(img.style.transform).toContain('scale(0.');

    fireEvent.click(screen.getByRole('button', { name: 'Сбросить' }));
    expect(img.style.transform).toBe('translate(0px, 0px) scale(1)');

    fireEvent.click(dialog);
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('imposition-preview-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('shows an error message if the preview image fails to load', () => {
    render(<ImpositionPreviewModal imageUrl="/broken.png" onClose={vi.fn()} />);
    const img = screen.getByAltText<HTMLImageElement>('Оттиск задания');
    fireEvent.error(img);
    expect(screen.getByRole('alert').textContent).toMatch(/Не удалось загрузить/);
    expect(img.hidden).toBe(true);
  });
});
