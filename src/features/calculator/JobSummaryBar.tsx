import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { PrintOsJobSnapshot } from '../../shared/types/calculator';
import { Button } from '../../shared/ui/Button';
import { Icon } from '../../shared/ui/Icon';

interface JobSummaryProps {
  snapshot: PrintOsJobSnapshot | null;
  onReadFromJob?: () => Promise<void>;
  readingImposition?: boolean;
  previewOpen?: boolean;
  onPreviewOpenChange?: (open: boolean) => void;
}

export function JobSummaryBar({
  snapshot,
  onReadFromJob,
  readingImposition,
  previewOpen,
  onPreviewOpenChange,
}: JobSummaryProps) {
  const [state, setState] = useState<'idle' | 'reading' | 'done' | 'failed'>('idle');
  const [overflow, setOverflow] = useState(0);
  const wrapRef = useRef<HTMLSpanElement>(null);
  const textRef = useRef<HTMLElement>(null);
  const jobName = snapshot?.jobName ?? 'Имя задания недоступно';
  const reading = state === 'reading' || Boolean(readingImposition);
  useLayoutEffect(() => {
    const wrapEl = wrapRef.current;
    const textEl = textRef.current;
    if (!wrapEl || !textEl) {
      setOverflow(0);
      return;
    }
    const measure = () => setOverflow(Math.max(0, textEl.scrollWidth - wrapEl.clientWidth));
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(wrapEl);
    return () => observer?.disconnect();
  }, [jobName]);
  async function read() {
    setState('reading');
    try {
      await onReadFromJob?.();
      setState('done');
    } catch {
      setState('failed');
    }
  }
  if (!snapshot) return <p class="muted job-hint">На странице задания PrintOS подключается автоматически.</p>;
  const hasPreview = Boolean(snapshot.previewImageUrl);
  const previewChecked = Boolean(previewOpen && hasPreview);

  return (
    <section class="job-card" aria-label="Задание PrintOS">
      <span class="job-name-wrap" ref={wrapRef} title={jobName}
        data-overflow={overflow > 2 ? 'true' : undefined}
        style={overflow > 2 ? {
          '--job-scroll': `-${overflow}px`,
          '--job-scroll-dur': `${Math.max(2.5, overflow / 30).toFixed(1)}s`,
        } : undefined}>
        <strong class="job-name" ref={textRef}>{jobName}</strong>
      </span>
      <span class="job-metrics">{snapshot.rowsPerCopy ?? '—'} ряд. · {snapshot.repeatLengthMm?.toLocaleString('ru-RU', {
        maximumFractionDigits: 8,
      }) ?? '—'} мм</span>
      <label
        class={`eye-toggle${previewChecked ? ' eye-toggle--active' : ''}${!hasPreview ? ' eye-toggle--disabled' : ''}`}
        title={hasPreview ? 'Просмотр оттиска' : 'Изображение оттиска недоступно'}
      >
        <input
          type="checkbox"
          class="sr-only"
          aria-label="Просмотр оттиска"
          checked={previewChecked}
          disabled={!hasPreview}
          onChange={(event) => onPreviewOpenChange?.(event.currentTarget.checked)}
        />
        <Icon name="eye" />
      </label>
      {onReadFromJob && !snapshot.impositionLoaded &&
        <Button busy={reading} onClick={read}>{reading ? 'Считываем…' : 'Считать'}</Button>}
      {reading && <p role="status" class="sr-only">Загружаем данные оттиска…</p>}
      {state === 'done' && snapshot.impositionLoaded && <p role="status" class="sr-only">Данные оттиска загружены.</p>}
      {(state === 'failed' || state === 'done') && !snapshot.impositionLoaded &&
        <p role="alert" class="error">Не удалось считать данные. Откройте вкладку «Шаг и оттиск» или повторите попытку.</p>}
    </section>
  );
}
