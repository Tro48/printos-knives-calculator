import { useEffect, useRef, useState } from 'preact/hooks';
import { Button } from '../../shared/ui/Button';

export type ApplyCopies = (copies: number) => Promise<{ ok: boolean; reason?: string }>;

interface Feedback {
  copies: number;
  failure?: string;
  message?: string;
}

export function ApplyCopiesButton({ copies, onApplyCopies }: { copies: number | null; onApplyCopies?: ApplyCopies }) {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const current = feedback?.copies === copies ? feedback : null;
  const copyField = useRef<HTMLInputElement>(null);
  useEffect(() => setFeedback(null), [copies]);

  async function apply() {
    if (!onApplyCopies || copies === null || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const { ok, reason } = await onApplyCopies(copies);
      setFeedback(ok ? { copies, message: `Тираж применён. Копий: ${copies}.` } :
        { copies, failure: reason || 'Не удалось применить тираж.' });
    } catch {
      setFeedback({ copies, failure: 'Не удалось применить тираж.' });
    } finally {
      setBusy(false);
    }
  }

  function selectResult() {
    copyField.current?.focus();
    copyField.current?.select();
  }

  async function copy() {
    if (!current) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(String(copies));
      } else {
        // PrintOS can run on an HTTP intranet without the Clipboard API.
        selectResult();
        if (!document.execCommand('copy')) throw new Error();
      }
      setFeedback({ ...current, message: 'Количество копий скопировано.' });
    } catch {
      selectResult();
      setFeedback({ ...current, message: 'Скопируйте выделенное число через меню браузера.' });
    }
  }

  return (
    <div class="stack-small">
      <Button variant="primary" busy={busy} disabled={copies === null || !onApplyCopies} onClick={apply}>
        {busy ? 'Применяем…' : 'Применить тираж'}
      </Button>
      {current?.failure && <div class="recovery stack-small">
        <p class="error" role="alert">{current.failure}</p>
        <div class="actions">
          <input class="copy-value" ref={copyField} readOnly value={String(copies)} aria-label="Копии для переноса" />
          <Button onClick={copy}>Скопировать результат</Button>
        </div>
      </div>}
      <p role="status" class="feedback">{busy ? 'Передаём тираж в PrintOS…' : current?.message}</p>
    </div>
  );
}
