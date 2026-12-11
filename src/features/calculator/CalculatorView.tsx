import { useRef, useState } from 'preact/hooks';
import { useSyncedStorage } from '../../shared/storage/useSyncedStorage';
import type { PrintOsJobSnapshot } from '../../shared/types/calculator';
import { resolveFinishingOptions } from '../../shared/types/settings';
import { Checkbox } from '../../shared/ui/Checkbox';
import { NumberField } from '../../shared/ui/NumberField';
import { ApplyCopiesButton, type ApplyCopies } from './ApplyCopiesButton';
import { calculateCopies } from './calculateCopies';
import { CutEditor, type ApplyCut } from './CutEditor';
import { ImpositionPreviewModal } from './ImpositionPreviewModal';
import { findJobMaxRows } from './jobMaxRowsCache';
import { JobSummaryBar } from './JobSummaryBar';
import { computeRowBounds } from './rowBounds';
import { RowsEditor, RowsEditorSkeleton, type ApplyRows } from './RowsEditor';

export interface CalculatorViewProps {
  snapshot: PrintOsJobSnapshot | null;
  onReadFromJob?: () => Promise<void>;
  readingImposition?: boolean;
  onApplyCopies?: ApplyCopies;
  onApplyRows?: ApplyRows;
  onApplyCut?: ApplyCut;
  previewOpen?: boolean;
  onPreviewOpenChange?: (open: boolean) => void;
}

function positiveCount(raw: string) {
  const count = Number(raw);
  return /^\d+$/.test(raw) && Number.isSafeInteger(count) && count > 0 ? count : NaN;
}

function countError(raw: string) {
  return raw && !Number.isFinite(positiveCount(raw)) ? 'Введите целое число от 1.' : undefined;
}

const meters = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 4 });

function CalculatorForm({
  snapshot,
  onReadFromJob,
  readingImposition,
  onApplyCopies,
  onApplyRows,
  onApplyCut,
  previewOpen,
  onPreviewOpenChange,
}: CalculatorViewProps) {
  const [streams, setStreams] = useState('1');
  const [labelsPerRow, setLabelsPerRow] = useState('1');
  const [orderQuantity, setOrderQuantity] = useState('');
  const [extraMeters, setExtraMeters] = useState('');
  const [settings] = useSyncedStorage('settings');
  const [jobMaxRows] = useSyncedStorage('jobMaxRows');
  const finishingOptions = resolveFinishingOptions(settings);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [localPreviewOpen, setLocalPreviewOpen] = useState(false);

  const isControlledPreview = onPreviewOpenChange !== undefined;
  const isPreviewOpen = Boolean(
    (isControlledPreview ? previewOpen : localPreviewOpen) && snapshot?.previewImageUrl,
  );
  const setPreviewOpen = (open: boolean) => {
    if (isControlledPreview) {
      onPreviewOpenChange(open);
    } else {
      setLocalPreviewOpen(open);
    }
  };

  const initialImpositionRef = useRef<{ rows: number; repeatLengthMm: number } | null>(null);
  if (
    !initialImpositionRef.current &&
    snapshot?.impositionLoaded &&
    snapshot.rowsPerCopy !== null &&
    snapshot.repeatLengthMm !== null
  ) {
    initialImpositionRef.current = {
      rows: snapshot.rowsPerCopy,
      repeatLengthMm: snapshot.repeatLengthMm,
    };
  }
  const cachedMaxRows = findJobMaxRows(jobMaxRows, snapshot?.jobName);
  const rowBounds = initialImpositionRef.current
    ? computeRowBounds(
        initialImpositionRef.current.rows,
        initialImpositionRef.current.repeatLengthMm,
        cachedMaxRows,
      )
    : null;

  const baselineRef = useRef<{ copies: number; rows: number } | null>(null);
  const rowsEditedRef = useRef(false);
  if (
    !rowsEditedRef.current &&
    snapshot?.impositionLoaded &&
    snapshot.rowsPerCopy !== null &&
    snapshot.currentCopies !== null &&
    snapshot.currentCopies >= 1
  ) {
    baselineRef.current = { copies: snapshot.currentCopies, rows: snapshot.rowsPerCopy };
  }

  const hasCalculatorInputs =
    (streams.trim() !== '' && streams.trim() !== '1') ||
    (labelsPerRow.trim() !== '' && labelsPerRow.trim() !== '1') ||
    orderQuantity.trim() !== '' ||
    extraMeters.trim() !== '' ||
    selectedIds.length > 0;

  const handleApplyRows: ApplyRows | undefined = onApplyRows
    ? async (rows, bounds, targetCopies) => {
        const res =
          targetCopies !== undefined
            ? await onApplyRows(rows, bounds, targetCopies)
            : await onApplyRows(rows, bounds);
        if (res.ok) rowsEditedRef.current = true;
        return res;
      }
    : undefined;

  const handleApplyCopies: ApplyCopies | undefined = onApplyCopies
    ? async (copies) => {
        const res = await onApplyCopies(copies);
        if (res.ok && snapshot?.rowsPerCopy) {
          rowsEditedRef.current = false;
          baselineRef.current = { copies, rows: snapshot.rowsPerCopy };
        }
        return res;
      }
    : undefined;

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
        <JobSummaryBar
          snapshot={snapshot}
          onReadFromJob={onReadFromJob}
          readingImposition={readingImposition}
          previewOpen={isPreviewOpen}
          onPreviewOpenChange={setPreviewOpen}
        />
        {handleApplyRows && (
          snapshot?.impositionLoaded && snapshot.rowsPerCopy !== null && rowBounds ? (
            <RowsEditor
              rowsPerCopy={snapshot.rowsPerCopy}
              bounds={rowBounds}
              onApplyRows={handleApplyRows}
              baselineCopies={baselineRef.current}
              canRecalculateCopies={!hasCalculatorInputs}
              disabled={readingImposition}
            />
          ) : (
            <RowsEditorSkeleton loading={Boolean(readingImposition)} />
          )
        )}
        <CutEditor onApplyCut={onApplyCut} disabled={readingImposition} />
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
          <ApplyCopiesButton copies={copiesResult} onApplyCopies={handleApplyCopies} />
        </section>
      </div>
      {!isControlledPreview && isPreviewOpen && snapshot?.previewImageUrl && (
        <ImpositionPreviewModal
          imageUrl={snapshot.previewImageUrl}
          jobName={snapshot.jobName}
          onClose={() => setPreviewOpen(false)}
        />
      )}
    </div>
  );
}

export function CalculatorView(props: CalculatorViewProps) {
  // A temporarily missing title during a tab switch is still the same job.
  const lastJob = useRef<string | null>(null);
  if (props.snapshot?.jobName != null) lastJob.current = props.snapshot.jobName;
  return <CalculatorForm key={lastJob.current} {...props} />;
}
