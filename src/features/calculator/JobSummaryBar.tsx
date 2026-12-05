import { useState } from 'preact/hooks';
import type { PrintOsJobSnapshot } from '../../shared/types/calculator';
import { Button } from '../../shared/ui/Button';

interface JobSummaryProps {
  snapshot: PrintOsJobSnapshot | null;
  onReadFromJob?: () => Promise<void>;
}

export function JobSummaryBar({ snapshot, onReadFromJob }: JobSummaryProps) {
  const [state, setState] = useState<'idle' | 'reading' | 'done' | 'failed'>('idle');
  const reading = state === 'reading';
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

  const jobName = snapshot.jobName ?? 'Имя задания недоступно';
  return (
    <section class="job-card" aria-label="Задание PrintOS">
      <strong class="job-name" title={jobName}>{jobName}</strong>
      <span class="job-metrics">{snapshot.rowsPerCopy ?? '—'} ряд. · {snapshot.repeatLengthMm?.toLocaleString('ru-RU', {
        maximumFractionDigits: 8,
      }) ?? '—'} мм</span>
      {onReadFromJob && !snapshot.impositionLoaded &&
        <Button busy={reading} onClick={read}>{reading ? 'Считываем…' : 'Считать'}</Button>}
      {reading && <p role="status" class="sr-only">Загружаем данные оттиска…</p>}
      {state === 'done' && snapshot.impositionLoaded && <p role="status" class="sr-only">Данные оттиска загружены.</p>}
      {(state === 'failed' || state === 'done') && !snapshot.impositionLoaded &&
        <p role="alert" class="error">Не удалось считать данные. Откройте вкладку «Шаг и оттиск» или повторите попытку.</p>}
    </section>
  );
}
