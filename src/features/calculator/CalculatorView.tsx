import { useRef, useState } from 'preact/hooks';
import type { PrintOsJobSnapshot } from '../../shared/types/calculator';
import { Checkbox } from '../../shared/ui/Checkbox';
import { NumberField } from '../../shared/ui/NumberField';
import { ApplyCopiesButton, type ApplyCopies } from './ApplyCopiesButton';
import { calculateCopies } from './calculateCopies';
import { JobSummaryBar } from './JobSummaryBar';

export interface CalculatorViewProps {
  snapshot: PrintOsJobSnapshot | null;
  onReadFromJob?: () => Promise<void>;
  onApplyCopies?: ApplyCopies;
}

function positiveCount(raw: string) {
  const count = Number(raw);
  return /^\d+$/.test(raw) && Number.isSafeInteger(count) && count > 0 ? count : NaN;
}

function countError(raw: string) {
  return raw && !Number.isFinite(positiveCount(raw)) ? 'Введите целое число от 1.' : undefined;
}

const meters = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 4 });

function CalculatorForm({ snapshot, onReadFromJob, onApplyCopies }: CalculatorViewProps) {
  const [streams, setStreams] = useState('');
  const [labelsPerRow, setLabelsPerRow] = useState('');
  const [orderQuantity, setOrderQuantity] = useState('');
  const [extraMeters, setExtraMeters] = useState('');
  const [isMatteLam, setMatteLam] = useState(false);
  const [is3D, set3D] = useState(false);
  const [isSCO, setSCO] = useState(false);
  const extra = extraMeters === '' ? 0 :
    /^(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(extraMeters) ? Number(extraMeters.replace(',', '.')) : NaN;
  const result = calculateCopies({
    rowsPerCopy: snapshot?.rowsPerCopy ?? 0,
    repeatLengthMm: snapshot?.repeatLengthMm ?? 0,
    streams: positiveCount(streams),
    labelsPerRow: positiveCount(labelsPerRow),
    orderQuantity: positiveCount(orderQuantity),
    extraMeters: extra, isMatteLam, is3D, isSCO,
  });
  const copiesResult = result && Number.isSafeInteger(result.copiesResult) ? result.copiesResult : null;

  return (
    <div class="calc-layout">
      <div class="calc-inputs">
        <div class="field-pair">
          <NumberField label="Количество ручьев" value={streams} onChange={setStreams} error={countError(streams)} required />
          <NumberField label="Этикеток в ряду" value={labelsPerRow} onChange={setLabelsPerRow} error={countError(labelsPerRow)} required />
        </div>
        <NumberField label="Тираж по заявке (шт.)" value={orderQuantity} onChange={setOrderQuantity}
          error={countError(orderQuantity)} required />
        <fieldset class="finishing">
          <legend>Отделка</legend>
          <Checkbox label="Матовая ламинация" note="мин. 30 м" checked={isMatteLam} onChange={setMatteLam} />
          <Checkbox label="3D отделка" note="+70 м" checked={is3D} onChange={set3D} />
          <Checkbox label="СЦО" note="+100 м" checked={isSCO} onChange={setSCO} />
        </fieldset>
        <NumberField label="Доп. надбавка (м)" decimal value={extraMeters} placeholder="0" onChange={setExtraMeters}
          error={Number.isFinite(extra) ? undefined : 'Введите число от 0.'} />
      </div>
      <div class="calc-side">
        <JobSummaryBar snapshot={snapshot} onReadFromJob={onReadFromJob} />
        <section class="result stack-small" aria-label="Результат расчёта" aria-live="polite" aria-atomic="true">
          {result && copiesResult !== null ? <>
            <div class="result-head">
              <span class="muted">Копий на печать</span>
              <strong class="result-value">{copiesResult.toLocaleString('ru-RU')}</strong>
            </div>
            <dl>
              <div class="detail-row"><dt>Этикеток в копии</dt><dd>{result.labelsPerCopy.toLocaleString('ru-RU')}</dd></div>
              <div class="detail-row"><dt>Чистый метраж</dt><dd>{meters.format(result.baseMeters)} м</dd></div>
              <div class="detail-row"><dt>Надбавка</dt><dd>{meters.format(result.totalMeters - result.baseMeters)} м</dd></div>
              <div class="detail-row"><dt>Итого метров</dt><dd>{meters.format(result.totalMeters)} м</dd></div>
            </dl>
          </> : <p class="muted">{result ? 'Расчёт выходит за допустимый диапазон.' :
            !snapshot?.impositionLoaded ? 'Нет данных оттиска.' :
            'Введите параметры.'}</p>}
        </section>
        <ApplyCopiesButton copies={copiesResult} onApplyCopies={onApplyCopies} />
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
