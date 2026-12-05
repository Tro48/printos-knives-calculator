import type { JSX } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { KnifeRecord } from '../../shared/types/knife';
import { Button } from '../../shared/ui/Button';
import { KNIFE_FIELDS } from '../knives/knifeFields';

interface KnifeFormProps {
  knife: KnifeRecord | null;
  onSave: (record: KnifeRecord) => Promise<void>;
  onClose: () => void;
}

export function KnifeFormModal({ knife, onSave, onClose }: KnifeFormProps) {
  const [draft, setDraft] = useState<Omit<KnifeRecord, 'id'>>(knife ?? { name: '', streams: '' });
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const dialog = dialogRef.current!;
    const opener = document.activeElement;
    if (dialog.showModal) dialog.showModal();
    else dialog.open = true;
    dialog.querySelector('input')?.focus();
    return () => {
      dialog.close?.();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  async function submit(event: JSX.TargetedSubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    const name = draft.name.trim();
    const streams = draft.streams.trim();
    if (!name || !streams) {
      dialogRef.current?.querySelector<HTMLInputElement>(name ? '#knife-streams' : '#knife-name')?.focus();
      return;
    }
    setSaving(true);
    try {
      const record: KnifeRecord = { id: knife?.id ?? crypto.randomUUID(), name, streams };
      for (const [field] of KNIFE_FIELDS) {
        const value = draft[field]?.trim();
        if (value) record[field] = value;
      }
      await onSave(record);
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Не удалось сохранить нож. Повторите попытку.');
      setSaving(false);
    }
  }

  function navigate(event: JSX.TargetedKeyboardEvent<HTMLDialogElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      if (!saving) onClose();
    }
    if (event.key !== 'Tab') return;
    const controls = event.currentTarget.querySelectorAll<HTMLElement>('input, button:enabled');
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  }

  return <dialog role="dialog" aria-modal="true" aria-labelledby="knife-form-title" class="knife-dialog"
    ref={dialogRef} onKeyDown={navigate} onCancel={(event) => { event.preventDefault(); if (!saving) onClose(); }}>
    <form noValidate onSubmit={submit} class="stack">
      <h2 id="knife-form-title">{knife ? 'Редактировать нож' : 'Добавить нож'}</h2>
      <p class="muted">Звёздочкой отмечены обязательные поля.</p>
      <div class="knife-fields">{KNIFE_FIELDS.map(([field, label]) => {
        const required = field === 'name' || field === 'streams';
        const invalid = submitted && required && !draft[field]?.trim();
        const id = `knife-${field}`;
        return <div class="field" key={field}>
          <label for={id}>{label}{required && <span aria-hidden="true"> *</span>}</label>
          <input id={id} value={draft[field] ?? ''} required={required} readOnly={saving}
            aria-invalid={invalid ? 'true' : undefined} aria-describedby={invalid ? `${id}-error` : undefined}
            onInput={(event) => {
              const value = event.currentTarget.value;
              setDraft((prev) => ({ ...prev, [field]: value }));
            }} />
          {invalid && <small role="alert" class="error" id={`${id}-error`}>
            {field === 'name' ? 'Введите название ножа.' : 'Укажите количество ручьев.'}
          </small>}
        </div>;
      })}</div>
      {error && <p role="alert" class="error">{error}</p>}
      <div class="actions dialog-actions">
        <Button disabled={saving} onClick={onClose}>Отмена</Button>
        <Button variant="primary" type="submit" busy={saving}>{saving ? 'Сохраняем…' : 'Сохранить'}</Button>
      </div>
    </form>
  </dialog>;
}
