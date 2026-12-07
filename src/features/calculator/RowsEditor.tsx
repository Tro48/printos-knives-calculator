import { useEffect, useId, useState } from 'preact/hooks';
import { Button } from '../../shared/ui/Button';
import { Icon } from '../../shared/ui/Icon';
import {
  estimateRepeatLengthMm,
  MIN_REPEAT_LENGTH_MM,
  validateRowsInput,
  type RowBounds,
} from './rowBounds';

export type ApplyRows = (
  rows: number,
  bounds: RowBounds,
) => Promise<{ ok: boolean; reason?: string }>;

interface RowsEditorProps {
  rowsPerCopy: number;
  bounds: RowBounds;
  onApplyRows: ApplyRows;
  disabled?: boolean;
}

interface RowsFeedback {
  rows: number;
  message?: string;
  failure?: string;
}

const mmFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });

export function RowsEditor({ rowsPerCopy, bounds, onApplyRows, disabled }: RowsEditorProps) {
  const inputId = useId();
  const noteId = `${inputId}-note`;
  const [draft, setDraft] = useState(() => String(rowsPerCopy));
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<RowsFeedback | null>(null);

  useEffect(() => {
    setDraft(String(rowsPerCopy));
  }, [rowsPerCopy]);

  const { value: parsed, error } = validateRowsInput(draft, bounds);
  const outOfRange = bounds.minRows > bounds.maxRows;
  const current = feedback?.rows === (parsed ?? rowsPerCopy) ? feedback : null;
  const baseValue = parsed ?? rowsPerCopy;
  const canDecrease = !busy && !disabled && !outOfRange && baseValue > bounds.minRows;
  const canIncrease = !busy && !disabled && !outOfRange && baseValue < bounds.maxRows;
  const canApply = !busy && !disabled && !outOfRange && parsed !== null && parsed !== rowsPerCopy;

  function step(delta: -1 | 1) {
    const next = Math.max(bounds.minRows, Math.min(bounds.maxRows, baseValue + delta));
    setDraft(String(next));
    setFeedback(null);
  }

  async function apply() {
    if (!canApply || parsed === null) return;
    setBusy(true);
    setFeedback(null);
    try {
      const result = await onApplyRows(parsed, bounds);
      setFeedback(
        result.ok
          ? { rows: parsed, message: `Ряды: ${parsed}.` }
          : { rows: parsed, failure: result.reason || 'Не удалось изменить количество рядов.' },
      );
    } catch {
      setFeedback({ rows: parsed, failure: 'Не удалось изменить количество рядов.' });
    } finally {
      setBusy(false);
    }
  }

  const rangeHint = outOfRange
    ? `Оттиск < ${MIN_REPEAT_LENGTH_MM} мм`
    : parsed !== null && parsed !== rowsPerCopy
      ? `${bounds.minRows}–${bounds.maxRows} · ≈ ${mmFormat.format(estimateRepeatLengthMm(bounds, parsed))} мм`
      : `${bounds.minRows}–${bounds.maxRows} (≥ ${MIN_REPEAT_LENGTH_MM} мм)`;

  return (
    <div class="rows-editor" role="group" aria-label="Изменение рядов">
      <div class="rows-editor__main">
        <label class="rows-editor__label" for={inputId}>Ряды</label>
        <div class="rows-editor__controls">
          <Button class="icon-button" aria-label="Уменьшить ряды" title="Уменьшить ряды"
            disabled={!canDecrease} onClick={() => step(-1)}>−</Button>
          <input id={inputId} type="text" inputMode="numeric" value={draft}
            disabled={busy || disabled || outOfRange} autoComplete="off" spellcheck={false}
            aria-invalid={error ? 'true' : undefined} title={error}
            aria-describedby={noteId}
            onInput={(event) => {
              setDraft(event.currentTarget.value);
              setFeedback(null);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                void apply();
              }
            }} />
          <Button class="icon-button" aria-label="Увеличить ряды" title="Увеличить ряды"
            disabled={!canIncrease} onClick={() => step(1)}>+</Button>
          <Button variant="secondary" class="icon-button" aria-label="Изменить ряды"
            title="Изменить ряды" busy={busy} disabled={!canApply} onClick={apply}>
            <Icon name="check" />
          </Button>
        </div>
        <small class="muted rows-editor__range" id={noteId}>{rangeHint}</small>
      </div>
      {error && <p class="error rows-editor__msg" role="alert">{error}</p>}
      {!error && current?.failure && <p class="error rows-editor__msg" role="alert">{current.failure}</p>}
      <p role="status" class="feedback rows-editor__msg">
        {busy ? 'Обновляем ряды в PrintOS…' : current?.message}
      </p>
    </div>
  );
}
