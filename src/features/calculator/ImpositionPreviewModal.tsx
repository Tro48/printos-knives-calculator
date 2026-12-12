import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Button } from '../../shared/ui/Button';
import { Icon } from '../../shared/ui/Icon';

export interface PreviewTransform {
  scale: number;
  x: number;
  y: number;
}

export interface ZoomInput {
  deltaY: number;
  deltaMode?: number;
  clientX: number;
  clientY: number;
  rect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;
}

export const MIN_PREVIEW_SCALE = 0.25;
export const MAX_PREVIEW_SCALE = 12;
const INITIAL_TRANSFORM: PreviewTransform = { scale: 1, x: 0, y: 0 };

/** Scales uniformly along X and Y while keeping the point under the cursor stationary. */
export function zoomAtPoint(
  current: PreviewTransform,
  input: ZoomInput,
): PreviewTransform {
  const rawDelta = input.deltaMode === 1 ? input.deltaY * 16 : input.deltaY;
  if (!Number.isFinite(rawDelta) || rawDelta === 0) return current;

  const clampedDelta = Math.max(-240, Math.min(240, rawDelta));
  const factor = Math.exp(-clampedDelta * 0.0025);
  const nextScale = Math.max(
    MIN_PREVIEW_SCALE,
    Math.min(MAX_PREVIEW_SCALE, current.scale * factor),
  );
  if (nextScale === current.scale) return current;

  const ratio = nextScale / current.scale;
  const mx = input.clientX - input.rect.left - input.rect.width / 2;
  const my = input.clientY - input.rect.top - input.rect.height / 2;
  return {
    scale: nextScale,
    x: mx - ratio * (mx - current.x),
    y: my - ratio * (my - current.y),
  };
}

interface PanSession {
  pointerId: number;
  startX: number;
  startY: number;
  originX: number;
  originY: number;
}

interface ImpositionPreviewModalProps {
  imageUrl: string;
  jobName?: string | null;
  onClose: () => void;
}

export function ImpositionPreviewModal({
  imageUrl,
  jobName,
  onClose,
}: ImpositionPreviewModalProps) {
  const [transform, setTransform] = useState<PreviewTransform>(INITIAL_TRANSFORM);
  const [imgState, setImgState] = useState<'loading' | 'loaded' | 'error'>('loading');
  const [dragging, setDragging] = useState(false);
  const viewportRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const prevUrlRef = useRef(imageUrl);
  const panRef = useRef<PanSession | null>(null);
  const pointerDownInsideRef = useRef(false);

  useLayoutEffect(() => {
    if (prevUrlRef.current !== imageUrl) {
      prevUrlRef.current = imageUrl;
      setTransform(INITIAL_TRANSFORM);
      setImgState('loading');
    }
    const img = imgRef.current;
    if (img?.complete && img.naturalWidth > 0) {
      setImgState('loaded');
    }
  }, [imageUrl]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      event.stopPropagation();
      const rect = viewport.getBoundingClientRect();
      setTransform((prev) =>
        zoomAtPoint(prev, {
          deltaY: event.deltaY,
          deltaMode: event.deltaMode,
          clientX: event.clientX,
          clientY: event.clientY,
          rect,
        }),
      );
    };

    viewport.addEventListener('wheel', handleWheel, { passive: false });
    return () => viewport.removeEventListener('wheel', handleWheel);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  function handlePointerDown(event: PointerEvent) {
    if (event.button !== 0) return;
    event.preventDefault();
    const pointerId = event.pointerId ?? 0;
    panRef.current = {
      pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: transform.x,
      originY: transform.y,
    };
    setDragging(true);
    const target = event.currentTarget as HTMLDivElement | null;
    target?.setPointerCapture?.(pointerId);
  }

  function handlePointerMove(event: PointerEvent) {
    const pan = panRef.current;
    if (!pan || (event.pointerId ?? 0) !== pan.pointerId) return;
    setTransform((prev) => ({
      ...prev,
      x: pan.originX + (event.clientX - pan.startX),
      y: pan.originY + (event.clientY - pan.startY),
    }));
  }

  function endPan(event: PointerEvent) {
    const pan = panRef.current;
    if (!pan || (event.pointerId ?? 0) !== pan.pointerId) return;
    panRef.current = null;
    setDragging(false);
    const target = event.currentTarget as HTMLDivElement | null;
    if (target?.hasPointerCapture?.(pan.pointerId)) {
      target.releasePointerCapture(pan.pointerId);
    }
  }

  function handleBackdropClick(event: MouseEvent) {
    const startedInside = pointerDownInsideRef.current;
    pointerDownInsideRef.current = false;
    if (startedInside || event.target !== event.currentTarget) return;
    onClose();
  }

  const isDefaultTransform =
    transform.scale === 1 && transform.x === 0 && transform.y === 0;
  const zoomPercent = `${Math.round(transform.scale * 100)}%`;

  return (
    <div
      class="preview-backdrop"
      data-testid="imposition-preview-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) {
          pointerDownInsideRef.current = false;
        }
      }}
      onClick={handleBackdropClick}
      onWheel={(event) => event.stopPropagation()}
    >
      <section
        class="preview-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Просмотр оттиска"
        onPointerDown={() => {
          pointerDownInsideRef.current = true;
        }}
        onClick={(event) => event.stopPropagation()}
      >
        <header class="preview-modal__header">
          <div class="preview-modal__title" title={jobName ?? undefined}>
            <strong>Оттиск</strong>
            {jobName && <span class="muted preview-modal__job">{jobName}</span>}
          </div>
          <div class="preview-modal__actions">
            <span class="muted preview-modal__zoom" aria-live="polite">
              {zoomPercent}
            </span>
            <Button
              variant="ghost"
              class="preview-modal__reset"
              disabled={isDefaultTransform}
              onClick={() => setTransform(INITIAL_TRANSFORM)}
            >
              Сбросить
            </Button>
            <Button
              variant="ghost"
              class="icon-button"
              aria-label="Закрыть просмотр оттиска"
              title="Закрыть"
              onClick={onClose}
            >
              <Icon name="close" />
            </Button>
          </div>
        </header>
        <div
          ref={viewportRef}
          class={`preview-modal__viewport${dragging ? ' preview-modal__viewport--dragging' : ''}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endPan}
          onPointerCancel={endPan}
          onLostPointerCapture={endPan}
          onDblClick={() => setTransform(INITIAL_TRANSFORM)}
        >
          {imgState === 'loading' && (
            <p class="muted preview-modal__status" role="status">
              Загрузка оттиска…
            </p>
          )}
          {imgState === 'error' && (
            <p class="error preview-modal__status" role="alert">
              Не удалось загрузить изображение оттиска.
            </p>
          )}
          <img
            ref={imgRef}
            src={imageUrl}
            alt={jobName ? `Оттиск ${jobName}` : 'Оттиск задания'}
            class={`preview-modal__img${imgState === 'loading' ? ' preview-modal__img--loading' : ''}`}
            draggable={false}
            hidden={imgState === 'error'}
            style={{
              transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`,
            }}
            onLoad={() => setImgState('loaded')}
            onError={() => setImgState('error')}
          />
        </div>
      </section>
    </div>
  );
}
