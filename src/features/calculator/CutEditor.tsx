import { useId, useState } from 'preact/hooks';
import { Button } from '../../shared/ui/Button';
import { Checkbox } from '../../shared/ui/Checkbox';
import { Icon } from '../../shared/ui/Icon';
import { sanitizeNumericInput } from '../../shared/ui/NumberField';

export type ApplyCut = (
  sheets: number,
  useLeadIn: boolean,
) => Promise<{ ok: boolean; reason?: string }>;

interface CutEditorProps {
  onApplyCut?: ApplyCut;
  disabled?: boolean;
}

interface CutFeedback {
  message?: string;
  failure?: string;
}

export function CutEditor({ onApplyCut, disabled }: CutEditorProps) {
  const inputId = useId();
  const statusId = `${inputId}-status`;
  const [draft, setDraft] = useState('');
  const [useLeadIn, setUseLeadIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<CutFeedback | null>(null);

  const trimmed = draft.trim();
  const parsed =
    /^\d+$/.test(trimmed) && Number.isSafeInteger(Number(trimmed))
      ? Number(trimmed)
      : null;
  const canApply = Boolean(onApplyCut) && !busy && !disabled && parsed !== null;

  async function apply() {
    if (!canApply || parsed === null || !onApplyCut) return;
    setBusy(true);
    setFeedback(null);
    try {
      const result = await onApplyCut(parsed, useLeadIn);
      const targetLabel = useLeadIn ? 'Вводимые листы' : 'Выводимые листы';
      setFeedback(
        result.ok
          ? { message: `${targetLabel}: ${parsed}.` }
          : { failure: result.reason || 'Не удалось обновить CUT.' },
      );
    } catch {
      setFeedback({ failure: 'Не удалось обновить CUT.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div class="cut-editor" role="group" aria-label="Настройка CUT">
      <div class="cut-editor__main">
        <label class="cut-editor__label" for={inputId}>Добавить CUT</label>
        <div class="cut-editor__controls">
          <input
            id={inputId}
            type="text"
            inputMode="numeric"
            value={draft}
            disabled={busy || disabled}
            autoComplete="off"
            spellcheck={false}
            aria-describedby={statusId}
            onInput={(event) => {
              const field = event.currentTarget;
              const next = sanitizeNumericInput(field.value);
              if (field.value !== next) field.value = next;
              if (next !== draft) {
                setDraft(next);
                setFeedback(null);
              }
            }}
          />
          <Button
            variant="secondary"
            class="icon-button"
            aria-label="Записать CUT"
            title={useLeadIn ? 'Добавить CUT на вводимые листы' : 'Добавить CUT на выводимые листы'}
            busy={busy}
            disabled={!canApply}
            onClick={apply}
          >
            <Icon name="plus" />
          </Button>
        </div>
        <div class="cut-editor__mode">
          <Checkbox
            label="Реж."
            checked={useLeadIn}
            disabled={busy || disabled}
            title="Включено — вводимые листы; выключено — выводимые листы"
            onChange={(checked) => {
              setUseLeadIn(checked);
              setFeedback(null);
            }}
          />
        </div>
      </div>
      {feedback?.failure && <p class="error cut-editor__msg" role="alert">{feedback.failure}</p>}
      <p id={statusId} role="status" class="feedback cut-editor__msg">
        {busy ? 'Обновляем CUT в PrintOS…' : feedback?.message}
      </p>
    </div>
  );
}
