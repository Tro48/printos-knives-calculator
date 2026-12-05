export type PluginMode = 'knives' | 'calculator';

export type FinishingRuleMode = 'min_allowance' | 'add';

export interface FinishingOption {
  id: string;
  name: string;
  meters: number;
  mode: FinishingRuleMode;
}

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
  finishingOptions: [],
};

export function resolveFinishingOptions(
  settings: { finishingOptions?: FinishingOption[] } | null | undefined,
): FinishingOption[] {
  return Array.isArray(settings?.finishingOptions) ? settings.finishingOptions : [];
}
