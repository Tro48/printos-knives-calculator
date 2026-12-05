import defaultKnives from '../../features/knives/defaultKnives.json';
import type { KnifeRecord } from '../types/knife';
import type { PluginSettings } from '../types/settings';
import { DEFAULT_SETTINGS, resolveFinishingOptions } from '../types/settings';
import type { UpdateState } from '../types/updater';
import { DEFAULT_UPDATE_STATE } from '../types/updater';

export interface WidgetPosition {
  x: number;
  y: number;
}

export interface WidgetSize {
  width: number;
  height: number;
}

export interface StorageSchema {
  settings: PluginSettings;
  knives: KnifeRecord[];
  recentKnifeIds: string[];
  updateState: UpdateState;
  widgetPosition: WidgetPosition;
  widgetSize: WidgetSize;
  widgetCollapsed: boolean;
  widgetPinned: boolean;
}

export type StorageKey = keyof StorageSchema;
export type StorageValue<K extends StorageKey> = StorageSchema[K];

const DEFAULT_KNIVES: KnifeRecord[] = defaultKnives.map((knife) => ({ ...knife }));

export const STORAGE_KEYS: readonly StorageKey[] = [
  'settings',
  'knives',
  'recentKnifeIds',
  'updateState',
  'widgetPosition',
  'widgetSize',
  'widgetCollapsed',
  'widgetPinned',
];

export const DEFAULT_STORAGE_VALUES: StorageSchema = {
  settings: DEFAULT_SETTINGS,
  knives: DEFAULT_KNIVES,
  recentKnifeIds: [],
  updateState: DEFAULT_UPDATE_STATE,
  widgetPosition: { x: 20, y: 20 },
  widgetSize: { width: 320, height: 320 },
  widgetCollapsed: false,
  widgetPinned: false,
};

type MemoryListener = (newValue: unknown, oldValue: unknown) => void;

const memoryStore = new Map<StorageKey, unknown>();
const memoryListeners = new Map<StorageKey, Set<MemoryListener>>();

function cloneValue<T>(value: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

function normalizeStoredValue<K extends StorageKey>(
  key: K,
  value: StorageSchema[K],
): StorageSchema[K] {
  if (key === 'settings') {
    const settings = value as PluginSettings;
    return {
      ...settings,
      showFloatingWidget: settings.showFloatingWidget ?? true,
      finishingOptions: resolveFinishingOptions(settings),
    } as StorageSchema[K];
  }
  return value;
}

function getStorageArea(): chrome.storage.StorageArea | null {
  if (typeof chrome === 'undefined' || !chrome.storage) {
    return null;
  }
  return chrome.storage.local ?? null;
}

function hasChromeChangeEvents(): boolean {
  return (
    typeof chrome !== 'undefined' &&
    Boolean(chrome.storage?.onChanged?.addListener)
  );
}

function readMemory<K extends StorageKey>(key: K): StorageSchema[K] {
  if (!memoryStore.has(key)) {
    memoryStore.set(key, cloneValue(DEFAULT_STORAGE_VALUES[key]));
  }
  return memoryStore.get(key) as StorageSchema[K];
}

function notifyMemoryListeners(key: StorageKey, oldValue: unknown, newValue: unknown): void {
  const listeners = memoryListeners.get(key);
  if (!listeners) {
    return;
  }
  for (const listener of listeners) {
    try {
      listener(newValue, oldValue);
    } catch {
      // A broken subscriber must not break storage operations.
    }
  }
}

async function loadValue<K extends StorageKey>(
  area: chrome.storage.StorageArea,
  key: K,
): Promise<StorageSchema[K]> {
  const result = (await area.get(key)) as Record<string, unknown>;
  const stored = result[key];

  if (stored !== undefined) {
    const value = normalizeStoredValue(key, stored as StorageSchema[K]);
    memoryStore.set(key, cloneValue(value));
    return value;
  }

  const fallback = cloneValue(DEFAULT_STORAGE_VALUES[key]);
  if (key === 'knives') {
    try {
      await area.set({ knives: fallback as KnifeRecord[] });
    } catch {
      // Reading still succeeds from the in-memory fallback.
    }
  }
  memoryStore.set(key, fallback);
  return fallback;
}

export function getDefaultValue<K extends StorageKey>(key: K): StorageSchema[K] {
  return cloneValue(DEFAULT_STORAGE_VALUES[key]);
}

export async function getStorage<K extends StorageKey>(key: K): Promise<StorageSchema[K]> {
  const area = getStorageArea();
  if (!area) {
    return readMemory(key);
  }

  try {
    return await loadValue(area, key);
  } catch {
    return readMemory(key);
  }
}

export async function setStorage<K extends StorageKey>(
  key: K,
  value: StorageSchema[K],
): Promise<void> {
  return setStorageValues({ [key]: value });
}

export async function setStorageValues(values: Partial<StorageSchema>): Promise<void> {
  const cloned = cloneValue(values);
  const next: Partial<StorageSchema> = cloned.settings === undefined
    ? cloned
    : { ...cloned, settings: normalizeStoredValue('settings', cloned.settings) };
  const keys = Object.keys(next) as StorageKey[];
  const changes = keys.map((key) => ({ key, previous: readMemory(key) }));
  const area = getStorageArea();
  if (area) await area.set(next);

  for (const key of keys) memoryStore.set(key, next[key]);
  if (!area || !hasChromeChangeEvents()) {
    for (const { key, previous } of changes) notifyMemoryListeners(key, previous, next[key]);
  }
}

export function subscribeToStorage<K extends StorageKey>(
  key: K,
  listener: (value: StorageSchema[K]) => void,
): () => void {
  if (hasChromeChangeEvents()) {
    const chromeListener = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: chrome.storage.AreaName,
    ): void => {
      if (areaName !== 'local') {
        return;
      }
      const change = changes[key];
      if (!change) {
        return;
      }
      const next =
        change.newValue === undefined
          ? cloneValue(DEFAULT_STORAGE_VALUES[key])
          : normalizeStoredValue(key, change.newValue as StorageSchema[K]);
      listener(next);
    };

    chrome.storage.onChanged.addListener(chromeListener);
    return () => chrome.storage.onChanged.removeListener(chromeListener);
  }

  const memoryListener: MemoryListener = (newValue) => {
    const next =
      newValue === undefined
        ? cloneValue(DEFAULT_STORAGE_VALUES[key])
        : normalizeStoredValue(key, newValue as StorageSchema[K]);
    listener(next);
  };

  let listeners = memoryListeners.get(key);
  if (!listeners) {
    listeners = new Set<MemoryListener>();
    memoryListeners.set(key, listeners);
  }
  listeners.add(memoryListener);

  return () => {
    listeners?.delete(memoryListener);
    if (listeners?.size === 0) {
      memoryListeners.delete(key);
    }
  };
}
