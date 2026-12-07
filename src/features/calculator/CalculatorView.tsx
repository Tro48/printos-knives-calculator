import { useRef, useState } from 'preact/hooks';
import { useSyncedStorage } from '../../shared/storage/useSyncedStorage';
import type { PrintOsJobSnapshot } from '../../shared/types/calculator';
import { resolveFinishingOptions } from '../../shared/types/settings';
import { Checkbox } from '../../shared/ui/Checkbox';
import { NumberField } from '../../shared/ui/NumberField';
import { ApplyCopiesButton, type ApplyCopies } from './ApplyCopiesButton';
import { calculateCopies } from './calculateCopies';
import { JobSummaryBar } from './JobSummaryBar';
import { computeRowBounds, type RowBounds } from './rowBounds';
import { RowsEditor, type ApplyRows } from './RowsEditor';

export interface CalculatorViewProps {
  snapshot: PrintOsJobSnapshot | null;
  onReadFromJob?: () => Promise<void>;
  readingImposition?: boolean;
  onApplyCopies?: ApplyCopies;
  onApplyRows?: ApplyRows;
}

function positiveCount(raw: string) {
  const count = Number(raw);
  return /^\d+$/.test(raw) && Number.isSafeInteger(count) && count > 0 ? count : NaN;
}

function countError(raw: string) {
  return raw && !Number.isFinite(positiveCount(raw)) ? 'Введите целое число от 1.' : undefined;
}

const meters = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 4 });

function CalculatorForm({ snapshot, onReadFromJob, readingImposition, onApplyCopies, onApplyRows }: CalculatorViewProps) {
  const [streams, setStreams] = useState('');
  const [labelsPerRow, setLabelsPerRow] = useState('');
  const [orderQuantity, setOrderQuantity] = useState('');
  const [extraMeters, setExtraMeters] = useState('');
  const [settings] = useSyncedStorage('settings');
  const finishingOptions = resolveFinishingOptions(settings);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const initialBoundsRef = useRef<RowBounds | null>(null);
  if (
    !initialBoundsRef.current &&
    snapshot?.impositionLoaded &&
    snapshot.rowsPerCopy !== null &&
    snapshot.repeatLengthMm !== null
  ) {
    initialBoundsRef.current = computeRowBounds(snapshot.rowsPerCopy, snapshot.repeatLengthMm);
  }
  const extra = extraMeters === '' ? 0 :
    /^(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(extraMeters) ? Number(extraMeters.replace(',', '.')) : NaN;
  const result = calculateCopies({
    rowsPerCopy: snapshot?.rowsPerCopy ?? 0,
    repeatLengthMm: snapshot?.repeatLengthMm ?? 0,
    streams: positiveCount(streams),
    labelsPerRow: positiveCount(labelsPerRow),
    orderQuantity: positiveCount(orderQuantity),
    extraMeters: extra,
    selectedFinishing: finishingOptions.filter((option) => selectedIds.includes(option.id)),
  });
  const copiesResult = result && Number.isSafeInteger(result.copiesResult) ? result.copiesResult : null;

  return (
    <div class="calc-layout">
      <div class="calc-entry">
        <JobSummaryBar snapshot={snapshot} onReadFromJob={onReadFromJob} readingImposition={readingImposition} />
        {onApplyRows && snapshot?.impositionLoaded && snapshot.rowsPerCopy !== null && initialBoundsRef.current && (
          <RowsEditor
            rowsPerCopy={snapshot.rowsPerCopy}
            bounds={initialBoundsRef.current}
            onApplyRows={onApplyRows}
            disabled={readingImposition}
          />
        )}
        <div class="calc-inputs">
          <NumberField label="Ручьи" value={streams} onChange={setStreams} error={countError(streams)} required />
          <NumberField label="В ряду" value={labelsPerRow} onChange={setLabelsPerRow} error={countError(labelsPerRow)} required />
          <NumberField label="Тираж (шт.)" value={orderQuantity} onChange={setOrderQuantity}
            error={countError(orderQuantity)} required />
          <NumberField label="Доп. (м)" decimal value={extraMeters} placeholder="0" onChange={setExtraMeters}
            error={Number.isFinite(extra) ? undefined : 'Введите число от 0.'} />
        </div>
      </div>
      <div class="calc-output">
        {finishingOptions.length > 0 && <div class="finishing" role="group" aria-label="Отделка">
          {finishingOptions.map((option) => (
            <Checkbox key={option.id} label={option.name} checked={selectedIds.includes(option.id)}
              onChange={(checked) => setSelectedIds((ids) =>
                checked ? [...ids, option.id] : ids.filter((id) => id !== option.id))} />
          ))}
        </div>}
        <section class="result-bar" aria-label="Результат расчёта">
          <div class="result-summary" aria-live="polite" aria-atomic="true">
            {result && copiesResult !== null ? <>
              <span class="sr-only">Копий на печать</span>
              <span><strong class="result-value">{copiesResult.toLocaleString('ru-RU')}</strong> <span aria-hidden="true">коп.</span></span>
              <small class="muted">{result.labelsPerCopy.toLocaleString('ru-RU')} шт/копия · {meters.format(result.totalMeters)} м</small>
            </> : <p class="muted">{result ? 'Расчёт выходит за допустимый диапазон.' :
              !snapshot?.impositionLoaded ? 'Нет данных оттиска.' : 'Введите параметры.'}</p>}
          </div>
          <ApplyCopiesButton copies={copiesResult} onApplyCopies={onApplyCopies} />
        </section>
      </div>
    </div>
  );
}

export function CalculatorView(props: CalculatorViewProps) {
  // A temporarily missing title during a tab switch is still the same job.
  const lastJob = useRef<string | null>(null);
  if (props.snapshot?.jobName != null) lastJob.current = props.snapshot.jobName;
  return <CalculatorForm key={lastJob.current} {...props} />;
}
