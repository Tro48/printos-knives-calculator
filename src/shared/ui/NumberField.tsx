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
        onInput={(event) => onChange(event.currentTarget.value)} onBlur={() => setVisited(true)}
        aria-invalid={problem ? 'true' : undefined} title={problem}
        aria-describedby={message ? `${id}-note` : undefined} />
      {message && <small class={problem ? 'sr-only' : 'muted'} id={`${id}-note`} aria-live="polite">{message}</small>}
    </div>
  );
}
