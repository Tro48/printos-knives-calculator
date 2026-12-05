import type { JSX, Ref } from 'preact';

interface ButtonProps extends JSX.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  busy?: boolean;
  buttonRef?: Ref<HTMLButtonElement>;
}

export function Button({
  variant = 'secondary',
  busy,
  disabled,
  class: extraClass,
  buttonRef,
  ...props
}: ButtonProps) {
  return (
    <button ref={buttonRef} type="button" {...props} class={`button button--${variant} ${extraClass ?? ''}`}
      disabled={Boolean(disabled || busy)} aria-busy={busy || undefined} />
  );
}
