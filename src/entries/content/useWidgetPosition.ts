import type { JSX } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { WidgetPosition } from '../../shared/storage/storageClient';
import { useSyncedStorage } from '../../shared/storage/useSyncedStorage';

interface Drag {
  pointer: number;
  offset: WidgetPosition;
}

export function useWidgetPosition() {
  const widget = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [saved, save] = useSyncedStorage('widgetPosition');
  const [preview, setPreview] = useState<WidgetPosition | null>(null);
  const [limit, setLimit] = useState({ x: window.innerWidth, y: window.innerHeight });

  useLayoutEffect(() => {
    const element = widget.current;
    if (!element) return;
    const measure = () => {
      const rect = element.getBoundingClientRect();
      setLimit({ x: Math.max(0, window.innerWidth - rect.width), y: Math.max(0, window.innerHeight - rect.height) });
    };
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(element);
    window.addEventListener('resize', measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  function clamp({ x, y }: WidgetPosition) {
    return { x: Math.max(0, Math.min(x, limit.x)), y: Math.max(0, Math.min(y, limit.y)) };
  }
  const position = clamp(preview ?? saved);

  function onPointerDown(event: JSX.TargetedPointerEvent<HTMLDivElement>) {
    const target = event.target;
    if (drag.current || event.button !== 0 || !(target instanceof Element) ||
      !target.closest('.panel-header') || target.closest('button')) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      pointer: event.pointerId,
      offset: { x: event.clientX - position.x, y: event.clientY - position.y },
    };
  }
  function fromPointer(event: JSX.TargetedPointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current || current.pointer !== event.pointerId) return null;
    return clamp({ x: event.clientX - current.offset.x, y: event.clientY - current.offset.y });
  }
  function onPointerMove(event: JSX.TargetedPointerEvent<HTMLDivElement>) {
    const next = fromPointer(event);
    if (next) setPreview(next);
  }
  function cancelDrag(event: JSX.TargetedPointerEvent<HTMLDivElement>) {
    if (drag.current?.pointer !== event.pointerId) return;
    drag.current = null;
    setPreview(null);
  }
  function onPointerUp(event: JSX.TargetedPointerEvent<HTMLDivElement>) {
    const next = fromPointer(event);
    if (!next) return;
    cancelDrag(event);
    void save(next);
  }
  function move(dx: number, dy: number) {
    void save(clamp({ x: position.x + dx, y: position.y + dy }));
  }
  return {
    widget, position, move,
    handlers: { onPointerDown, onPointerMove, onPointerUp, onLostPointerCapture: cancelDrag, onPointerCancel: cancelDrag },
  };
}
