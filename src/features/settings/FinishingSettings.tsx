import { useState } from 'preact/hooks';
import type { JSX } from 'preact';
import type { FinishingOption, FinishingRuleMode, PluginSettings } from '../../shared/types/settings';
import { DEFAULT_FINISHING_OPTIONS, resolveFinishingOptions } from '../../shared/types/settings';
import { Button } from '../../shared/ui/Button';

interface FinishingSettingsProps {
  settings: PluginSettings;
  onChange: (finishingOptions: FinishingOption[]) => void | Promise<void>;
}

const MODE_LABELS: Record<FinishingRuleMode, string> = {
  add: 'Добавлять к тиражу (+м)',
  min_allowance: 'Минимум приладки (м)',
};

function ruleLabel(option: Pick<FinishingOption, 'meters' | 'mode'>): string {
  return option.mode === 'min_allowance' ? `мин. ${option.meters} м` : `+${option.meters} м`;
}

function isDefaultOptions(options: readonly FinishingOption[]): boolean {
  return options.length === DEFAULT_FINISHING_OPTIONS.length &&
    options.every((option, index) => {
      const preset = DEFAULT_FINISHING_OPTIONS[index];
      return preset !== undefined &&
        option.id === preset.id &&
        option.name === preset.name &&
        option.meters === preset.meters &&
        option.mode === preset.mode;
    });
}

function parseMeters(raw: string): number | null {
  const normalized = raw.trim().replace(',', '.');
  if (normalized === '') return null;
  const value = Number(normalized);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `finishing-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function FinishingSettings({ settings, onChange }: FinishingSettingsProps) {
  const options = resolveFinishingOptions(settings);
  const [name, setName] = useState('');
  const [meters, setMeters] = useState('');
  const [mode, setMode] = useState<FinishingRuleMode>('add');
  const [error, setError] = useState('');

  function addOption(event: JSX.TargetedSubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = name.trim();
    const parsedMeters = parseMeters(meters);
    if (!trimmedName) {
      setError('Введите название отделки.');
      return;
    }
    if (parsedMeters === null) {
      setError('Введите число метров от 0.');
      return;
    }
    void onChange([
      ...options,
      { id: createId(), name: trimmedName, meters: parsedMeters, mode },
    ]);
    setName('');
    setMeters('');
    setMode('add');
    setError('');
  }

  function removeOption(id: string) {
    void onChange(options.filter((option) => option.id !== id));
  }

  function resetOptions() {
    void onChange(DEFAULT_FINISHING_OPTIONS.map((option) => ({ ...option })));
    setError('');
  }

  return (
    <section class="settings-card" aria-labelledby="finishing-heading">
      <h2 id="finishing-heading">Отделка для калькулятора</h2>
      <p class="muted">Настройте надбавки и минимальный метраж для каждой отделки.</p>
      {options.length > 0 ? <ul class="host-list" aria-label="Список отделок">
        {options.map((option) => <li key={option.id}>
          <span>{option.name}</span>
          <span class="muted">{ruleLabel(option)}</span>
          <Button variant="ghost" aria-label={`Удалить ${option.name}`}
            onClick={() => removeOption(option.id)}>Удалить</Button>
        </li>)}
      </ul> : <p class="empty-hosts">Список отделок пуст.</p>}
      <form class="field" onSubmit={addOption}>
        <label for="finishing-name">Название</label>
        <input id="finishing-name" value={name} autoComplete="off" spellcheck={false}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? 'finishing-error' : undefined}
          onInput={(event) => { setName(event.currentTarget.value); setError(''); }} />
        <label for="finishing-meters">Метры</label>
        <input id="finishing-meters" type="number" min="0" step="any" value={meters}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? 'finishing-error' : undefined}
          onInput={(event) => { setMeters(event.currentTarget.value); setError(''); }} />
        <label for="finishing-mode">Тип</label>
        <select id="finishing-mode" value={mode}
          onChange={(event) => {
            setMode(event.currentTarget.value === 'min_allowance' ? 'min_allowance' : 'add');
          }}>
          <option value="add">{MODE_LABELS.add}</option>
          <option value="min_allowance">{MODE_LABELS.min_allowance}</option>
        </select>
        {error && <p id="finishing-error" role="alert" class="error">{error}</p>}
        <div class="input-action">
          <Button type="submit" aria-label="Добавить отделку">Добавить</Button>
        </div>
      </form>
      {!isDefaultOptions(options) && <div>
        <Button variant="secondary" onClick={resetOptions}>Сбросить отделки</Button>
      </div>}
    </section>
  );
}
