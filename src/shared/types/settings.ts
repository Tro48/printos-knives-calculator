export type PluginMode = 'knives' | 'calculator';

export type FinishingRuleMode = 'min_allowance' | 'add';

export interface FinishingOption {
  id: string;
  name: string;
  meters: number;
  mode: FinishingRuleMode;
}

export const DEFAULT_FINISHING_OPTIONS: FinishingOption[] = [
  { id: 'matte-lam', name: 'Матовая ламинация', meters: 30, mode: 'min_allowance' },
  { id: '3d', name: '3D отделка', meters: 70, mode: 'add' },
  { id: 'sco', name: 'СЦО', meters: 100, mode: 'add' },
];

export interface PluginSettings {
  enabledModes: {
    knives: boolean;
    calculator: boolean;
  };
  defaultMode: PluginMode;
  allowedHosts: string[];
  githubRepo: string;
  showFloatingWidget: boolean;
  finishingOptions: FinishingOption[];
}

export const DEFAULT_SETTINGS: PluginSettings = {
  enabledModes: {
    knives: true,
    calculator: true,
  },
  defaultMode: 'knives',
  allowedHosts: [],
  githubRepo: 'Tro48/printos-knives-calculator',
  showFloatingWidget: true,
  finishingOptions: DEFAULT_FINISHING_OPTIONS,
};

export function resolveFinishingOptions(
  settings: { finishingOptions?: FinishingOption[] } | null | undefined,
): FinishingOption[] {
  return settings?.finishingOptions ?? DEFAULT_FINISHING_OPTIONS;
}
