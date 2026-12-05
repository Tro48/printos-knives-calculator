import type { JSX } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { setStorageValues, type StorageSchema, type WidgetPosition, type WidgetSize } from '../../shared/storage/storageClient';
import { useSyncedStorage } from '../../shared/storage/useSyncedStorage';
import { fitPosition, fitSize, resizeEdges, resizeFrom, sizeLimits, type Corner, type ResizeEdge, type WidgetBounds } from './widgetGeometry';

type WidgetPointer = JSX.TargetedPointerEvent<HTMLDivElement>;
interface Gesture {
  pointer: number;
  origin: WidgetPosition;
  start: WidgetBounds;
  edge?: ResizeEdge;
}

function getViewport() {
  return { width: window.innerWidth, height: window.innerHeight };
}

type WidgetPreferences = Pick<StorageSchema, 'widgetPosition' | 'widgetSize' | 'widgetPinned' | 'widgetCollapsed'>;

export function useWidgetPosition() {
  const widget = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const [savedPosition] = useSyncedStorage('widgetPosition');
  const [savedSize] = useSyncedStorage('widgetSize');
  const [pinned] = useSyncedStorage('widgetPinned');
  const [collapsed] = useSyncedStorage('widgetCollapsed');
  const [saveError, setSaveError] = useState(false);
  const writeId = useRef(0);
  const [preview, setPreview] = useState<WidgetBounds | null>(null);
  const [viewport, setViewport] = useState(getViewport);
  const [pillSize, setPillSize] = useState<WidgetSize>({ width: 0, height: 0 });
  const size = fitSize(preview?.size ?? savedSize, viewport);
  const visibleSize = collapsed ? pillSize : size;
  const position = fitPosition(preview?.position ?? savedPosition, visibleSize, viewport);

  useLayoutEffect(() => {
    const resize = () => setViewport(getViewport());
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  useLayoutEffect(() => {
    gesture.current = null;
    setPreview(null);
  }, [collapsed, pinned, viewport]);

  useLayoutEffect(() => {
    const element = widget.current;
    if (!collapsed || !element) return;
    const measure = () => {
      const { width, height } = element.getBoundingClientRect();
      setPillSize({ width, height });
    };
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(element);
    return () => observer?.disconnect();
  }, [collapsed]);

  async function persist(changes: Partial<WidgetPreferences>) {
    const id = ++writeId.current;
    setSaveError(false);
    try {
      await setStorageValues(changes);
    } catch {
      if (id === writeId.current) setSaveError(true);
    }
  }

  function moveTo(next: WidgetPosition) {
    void persist({ widgetPosition: fitPosition(next, visibleSize, viewport) });
  }

  function move(dx: number, dy: number) {
    moveTo({ x: position.x + dx, y: position.y + dy });
  }

  function dockCorner(corner: Corner) {
    moveTo({
      x: corner.endsWith('e') ? viewport.width - visibleSize.width - 12 : 12,
      y: corner.startsWith('s') ? viewport.height - visibleSize.height - 12 : 12,
    });
  }

  function saveBounds(next: WidgetBounds) {
    setPreview(next);
    void persist({ widgetPosition: next.position, widgetSize: next.size })
      .finally(() => setPreview((current) => current === next ? null : current));
  }

  function changeSize(next: WidgetSize, commit: boolean) {
    const fitted = fitSize(next, viewport);
    const bounds = { size: fitted, position: fitPosition(position, fitted, viewport) };
    if (commit) saveBounds(bounds);
    else setPreview(bounds);
  }

  function onPointerDown(event: WidgetPointer) {
    const target = event.target;
    if (gesture.current || event.button !== 0 || !(target instanceof Element)) return;
    const edge = resizeEdges.find((value) => value === target.getAttribute('data-resize'));
    if (!edge && (pinned || !target.closest('.panel-header') || target.closest('button, .move-controls'))) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = {
      pointer: event.pointerId, origin: { x: event.clientX, y: event.clientY }, start: { position, size }, edge,
    };
  }

  function fromPointer(event: WidgetPointer, current: Gesture) {
    const delta = { x: event.clientX - current.origin.x, y: event.clientY - current.origin.y };
    if (current.edge) return resizeFrom(current.start, current.edge, delta, viewport);
    const { x, y } = current.start.position;
    return { size, position: fitPosition({ x: x + delta.x, y: y + delta.y }, visibleSize, viewport) };
  }

  function onPointerMove(event: WidgetPointer) {
    const current = gesture.current;
    if (current?.pointer === event.pointerId) setPreview(fromPointer(event, current));
  }

  function cancelGesture(event: WidgetPointer) {
    if (gesture.current?.pointer !== event.pointerId) return;
    gesture.current = null;
    setPreview(null);
  }

  function onPointerUp(event: WidgetPointer) {
    const current = gesture.current;
    if (!current || current.pointer !== event.pointerId) return;
    const next = fromPointer(event, current);
    cancelGesture(event);
    if (current.edge) saveBounds(next);
    else moveTo(next.position);
  }

  return {
    widget, position, size, pinned, collapsed, saveError, move, dockCorner, changeSize, limits: sizeLimits(viewport),
    togglePin: () => persist({ widgetPinned: !pinned }),
    toggleCollapsed: () => persist({ widgetCollapsed: !collapsed }),
    handlers: { onPointerDown, onPointerMove, onPointerUp, onLostPointerCapture: cancelGesture, onPointerCancel: cancelGesture },
  };
}
