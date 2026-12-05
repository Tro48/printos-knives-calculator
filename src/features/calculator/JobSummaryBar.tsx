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
  const values = [
    ['Копии', snapshot?.currentCopies],
    ['Метраж, м', snapshot?.currentMeters],
    ['Рядов в копии', snapshot?.rowsPerCopy],
    ['Оттиск, мм', snapshot?.repeatLengthMm],
  ] as const;
  return (
    <section class="job-card stack-small" aria-label="Задание PrintOS">
      <h3>Задание PrintOS</h3>
      {snapshot ? <>
        <strong class="job-name">{snapshot.jobName ?? 'Имя задания недоступно'}</strong>
        <dl class="metrics">{values.map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd>{value?.toLocaleString('ru-RU', {
            maximumFractionDigits: 8,
          }) ?? 'Нет данных'}</dd></div>
        ))}</dl>
      </> : <p>На странице задания PrintOS помощник подключается автоматически.</p>}
      {onReadFromJob && !snapshot?.impositionLoaded &&
        <Button busy={reading} onClick={read}>{reading ? 'Считываем…' : 'Считать из задания'}</Button>}
      {reading && <p role="status">Загружаем данные оттиска…</p>}
      {state === 'done' && snapshot?.impositionLoaded && <p role="status">Данные оттиска загружены.</p>}
      {(state === 'failed' || state === 'done') && !snapshot?.impositionLoaded &&
        <p role="alert" class="error">Не удалось считать данные. Откройте вкладку «Шаг и оттиск» или повторите попытку.</p>}
    </section>
  );
}
