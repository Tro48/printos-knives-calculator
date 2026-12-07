import { useId, useState } from 'preact/hooks';

interface NumberFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  decimal?: boolean;
  required?: boolean;
  hint?: string;
  error?: string;
  placeholder?: string;
}

export function sanitizeNumericInput(raw: string, decimal = false): string {
  if (!decimal) return raw.replace(/\D+/g, '');
  const filtered = raw.replace(/[^\d.,]+/g, '');
  const separatorIndex = filtered.search(/[.,]/);
  if (separatorIndex === -1) return filtered;
  const head = filtered.slice(0, separatorIndex + 1);
  const tail = filtered.slice(separatorIndex + 1).replace(/[.,]+/g, '');
  return `${head}${tail}`;
}

export function NumberField({ label, value, onChange, decimal, required, hint, error, placeholder }: NumberFieldProps) {
  const id = useId();
  const [visited, setVisited] = useState(false);
  const problem = error || (required && visited && !value ? 'Заполните поле.' : undefined);
  const message = problem || hint;
  return (
    <div class="field">
      <label for={id}>{label}</label>
      <input id={id} type="text" inputMode={decimal ? 'decimal' : 'numeric'} required={required}
        value={value} placeholder={placeholder} autoComplete="off" spellcheck={false}
        onInput={(event) => {
          const field = event.currentTarget;
          const next = sanitizeNumericInput(field.value, decimal);
          if (field.value !== next) field.value = next;
          if (next !== value) onChange(next);
        }}
        onBlur={() => setVisited(true)}
        aria-invalid={problem ? 'true' : undefined} title={problem}
        aria-describedby={message ? `${id}-note` : undefined} />
      {message && <small class={problem ? 'sr-only' : 'muted'} id={`${id}-note`} aria-live="polite">{message}</small>}
    </div>
  );
}
