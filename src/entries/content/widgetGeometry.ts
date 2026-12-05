import type { WidgetPosition, WidgetSize } from '../../shared/storage/storageClient';

export const resizeEdges = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'] as const;
export type ResizeEdge = typeof resizeEdges[number];
export type Corner = Extract<ResizeEdge, 'nw' | 'ne' | 'sw' | 'se'>;
export interface WidgetBounds {
  position: WidgetPosition;
  size: WidgetSize;
}

const minSize = { width: 250, height: 180 };

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(value, max));
}

export function sizeLimits(viewport: WidgetSize) {
  return {
    min: minSize,
    max: {
      width: clamp(viewport.width - 16, minSize.width, 780),
      height: Math.max(minSize.height, viewport.height - 16),
    },
  };
}

export function fitSize(size: WidgetSize, viewport: WidgetSize): WidgetSize {
  const { min, max } = sizeLimits(viewport);
  return {
    width: clamp(size.width, min.width, max.width),
    height: clamp(size.height, min.height, max.height),
  };
}

export function fitPosition(position: WidgetPosition, size: WidgetSize, viewport: WidgetSize): WidgetPosition {
  return {
    x: clamp(position.x, 0, viewport.width - size.width),
    y: clamp(position.y, 0, viewport.height - size.height),
  };
}

export function resizeFrom(start: WidgetBounds, edge: ResizeEdge, delta: WidgetPosition, viewport: WidgetSize): WidgetBounds {
  const { min, max } = sizeLimits(viewport);
  const { width, height } = start.size;
  const { x, y } = start.position;
  const right = x + width;
  const bottom = y + height;
  const size = { width, height };
  const position = { x, y };

  if (edge.includes('w')) {
    size.width = clamp(width - delta.x, min.width, Math.min(max.width, right));
    position.x = right - size.width;
  } else if (edge.includes('e')) {
    size.width = clamp(width + delta.x, min.width, Math.min(max.width, viewport.width - x));
  }
  if (edge.includes('n')) {
    size.height = clamp(height - delta.y, min.height, Math.min(max.height, bottom));
    position.y = bottom - size.height;
  } else if (edge.includes('s')) {
    size.height = clamp(height + delta.y, min.height, Math.min(max.height, viewport.height - y));
  }
  return { position, size };
}
