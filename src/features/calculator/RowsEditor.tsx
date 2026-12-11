import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { Button } from '../../shared/ui/Button';
import { Icon } from '../../shared/ui/Icon';
import { sanitizeNumericInput } from '../../shared/ui/NumberField';
import { recalculateCopiesForRows } from './calculateCopies';
import {
  estimateRepeatLengthMm,
  MIN_REPEAT_LENGTH_MM,
  validateRowsInput,
  type RowBounds,
} from './rowBounds';

export type ApplyRows = (
  rows: number,
  bounds: RowBounds,
  targetCopies?: number,
) => Promise<{ ok: boolean; reason?: string }>;

interface RowsEditorProps {
  rowsPerCopy: number;
  bounds: RowBounds;
  onApplyRows: ApplyRows;
  baselineCopies?: { copies: number; rows: number } | null;
  canRecalculateCopies?: boolean;
  disabled?: boolean;
}

interface RowsFeedback {
  rows: number;
  message?: string;
  failure?: string;
}

const mmFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });

export function RowsEditor({
  rowsPerCopy,
  bounds,
  onApplyRows,
  baselineCopies,
  canRecalculateCopies,
  disabled,
}: RowsEditorProps) {
  const inputId = useId();
  const noteId = `${inputId}-note`;
  const [draft, setDraft] = useState(() => String(rowsPerCopy));
  const prevRowsRef = useRef(rowsPerCopy);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<RowsFeedback | null>(null);

  useEffect(() => {
    if (prevRowsRef.current !== rowsPerCopy) {
      prevRowsRef.current = rowsPerCopy;
      setDraft(String(rowsPerCopy));
    }
  }, [rowsPerCopy]);

  const { value: parsed, error } = validateRowsInput(draft, bounds);
  const outOfRange = bounds.minRows > bounds.maxRows;
  const current = feedback?.rows === (parsed ?? rowsPerCopy) ? feedback : null;
  const baseValue = parsed ?? rowsPerCopy;
  const canDecrease = !busy && !disabled && !outOfRange && baseValue > bounds.minRows;
  const canIncrease = !busy && !disabled && !outOfRange && baseValue < bounds.maxRows;
  const canApply = !busy && !disabled && !outOfRange && parsed !== null && parsed !== rowsPerCopy;
  const canRecalculate = Boolean(
    canRecalculateCopies && baselineCopies && baselineCopies.copies >= 1,
  );
  const previewCopies =
    canRecalculate && parsed !== null && parsed !== rowsPerCopy && baselineCopies
      ? recalculateCopiesForRows(baselineCopies.copies, baselineCopies.rows, parsed)
      : null;

  function step(delta: -1 | 1) {
    const next = Math.max(bounds.minRows, Math.min(bounds.maxRows, baseValue + delta));
    setDraft(String(next));
    setFeedback(null);
  }

  async function apply() {
    if (!canApply || parsed === null) return;
    const targetCopies = previewCopies !== null ? previewCopies : undefined;
    setBusy(true);
    setFeedback(null);
    try {
      const result =
        targetCopies !== undefined
          ? await onApplyRows(parsed, bounds, targetCopies)
          : await onApplyRows(parsed, bounds);
      setFeedback(
        result.ok
          ? {
              rows: parsed,
              message:
                targetCopies !== undefined
                  ? `Ряды: ${parsed} · Копий: ${targetCopies.toLocaleString('ru-RU')}.`
                  : `Ряды: ${parsed}.`,
            }
          : { rows: parsed, failure: result.reason || 'Не удалось изменить количество рядов.' },
      );
    } catch {
      setFeedback({ rows: parsed, failure: 'Не удалось изменить количество рядов.' });
    } finally {
      setBusy(false);
    }
  }

  const copiesHint =
    previewCopies !== null
      ? ` · ≈ ${previewCopies.toLocaleString('ru-RU')} коп.`
      : '';
  const rangeHint = outOfRange
    ? `Оттиск < ${MIN_REPEAT_LENGTH_MM} мм`
    : parsed !== null && parsed !== rowsPerCopy
      ? `${bounds.minRows}–${bounds.maxRows} · ≈ ${mmFormat.format(estimateRepeatLengthMm(bounds, parsed))} мм${copiesHint}`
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
              const field = event.currentTarget;
              const next = sanitizeNumericInput(field.value);
              if (field.value !== next) field.value = next;
              if (next !== draft) {
                setDraft(next);
                setFeedback(null);
              }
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
        <small class="muted rows-editor__range" id={noteId} title={rangeHint}>{rangeHint}</small>
      </div>
      {error && <p class="error rows-editor__msg" role="alert">{error}</p>}
      {!error && current?.failure && <p class="error rows-editor__msg" role="alert">{current.failure}</p>}
      <p role="status" class="feedback rows-editor__msg">
        {busy ? 'Обновляем ряды в PrintOS…' : current?.message}
      </p>
    </div>
  );
}

/** Fixed-height skeleton placeholder while imposition bounds are loading. */
export function RowsEditorSkeleton({ loading }: { loading?: boolean }) {
  return (
    <div
      class={`rows-editor rows-editor--skeleton${loading ? ' rows-editor--loading' : ''}`}
      aria-hidden="true"
    >
      <div class="rows-editor__main">
        <span class="rows-editor__label muted">Ряды</span>
        <div class="rows-editor__controls">
          <span class="skeleton-box skeleton-btn" />
          <span class="skeleton-box skeleton-input" />
          <span class="skeleton-box skeleton-btn" />
          <span class="skeleton-box skeleton-btn" />
        </div>
        <span class="skeleton-box skeleton-range" />
      </div>
    </div>
  );
}
