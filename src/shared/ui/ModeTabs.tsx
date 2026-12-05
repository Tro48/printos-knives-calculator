import type { JSX } from 'preact';
import type { PluginMode } from '../types/settings';
import { Button } from './Button';
import { Icon } from './Icon';

export const MODE_LABELS: Record<PluginMode, string> = { knives: 'Ножи', calculator: 'Калькулятор' };

interface ModeTabsProps {
  modes: PluginMode[];
  active: PluginMode;
  onChange: (mode: PluginMode) => void;
  idPrefix: string;
}

export function ModeTabs({ modes, active, onChange, idPrefix }: ModeTabsProps) {
  function navigate(event: JSX.TargetedKeyboardEvent<HTMLButtonElement>, index: number) {
    const positions: Record<string, number> = {
      ArrowLeft: (index + modes.length - 1) % modes.length,
      ArrowRight: (index + 1) % modes.length,
      Home: 0,
      End: modes.length - 1,
    };
    const next = positions[event.key];
    if (next === undefined || !modes[next]) return;
    event.preventDefault();
    onChange(modes[next]);
    event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  }
  return (
    <div class="mode-tabs" role="tablist" aria-label="Режим работы">
      {modes.map((mode, index) => (
        <Button key={mode} role="tab" id={`${idPrefix}-tab-${mode}`} variant="ghost"
          class={`icon-button${mode === active ? ' button--active' : ''}`}
          aria-label={MODE_LABELS[mode]} title={MODE_LABELS[mode]}
          aria-selected={mode === active} aria-controls={`${idPrefix}-panel-${mode}`}
          tabIndex={mode === active ? 0 : -1} onClick={() => onChange(mode)}
          onKeyDown={(event) => navigate(event, index)}><Icon name={mode} /></Button>
      ))}
    </div>
  );
}
