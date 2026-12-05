export type PluginMode = 'knives' | 'calculator';

export interface PluginSettings {
  enabledModes: {
    knives: boolean;
    calculator: boolean;
  };
  defaultMode: PluginMode;
  allowedHosts: string[];
  githubRepo: string;
}

export const DEFAULT_SETTINGS: PluginSettings = {
  enabledModes: {
    knives: true,
    calculator: true,
  },
  defaultMode: 'knives',
  allowedHosts: [],
  githubRepo: 'Tro48/printos-knives-calculator',
};
