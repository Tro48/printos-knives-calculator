import { normalizeHostEntry } from '../../printos/domainGuard';
import type { WidgetPosition, WidgetSize } from '../../shared/storage/storageClient';
import type { KnifeRecord } from '../../shared/types/knife';
import type { FinishingOption, PluginMode, PluginSettings } from '../../shared/types/settings';

export interface SettingsBundle {
  format: 'printos-helper-settings';
  version: 1;
  exportedAt: string;
  settings: PluginSettings;
  widgetPosition: WidgetPosition;
  widgetSize: WidgetSize;
  widgetCollapsed: boolean;
  widgetPinned: boolean;
  knives?: KnifeRecord[];
}

export type SettingsBundlePayload = Omit<SettingsBundle, 'format' | 'version' | 'exportedAt'>;

const FORMAT = 'printos-helper-settings';
const VERSION = 1;
const MIN_WIDGET_SIZE = { width: 230, height: 150 } as const;

function fail(message: string): never {
  throw new Error(message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseBoolean(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') fail(`Некорректное значение «${label}» в файле настроек.`);
  return value;
}

function parseMode(value: unknown): PluginMode {
  if (value === 'knives' || value === 'calculator') return value;
  fail('Некорректный режим по умолчанию в файле настроек.');
}

function parseAllowedHosts(value: unknown): string[] {
  if (!Array.isArray(value)) fail('Некорректный список разрешённых адресов в файле настроек.');
  const entries: unknown[] = value;
  const hosts = entries.map((entry) => {
    if (typeof entry !== 'string') fail('Некорректный адрес в списке разрешённых хостов.');
    const normalized = normalizeHostEntry(entry);
    if (!normalized) fail('В списке разрешённых адресов есть пустая запись.');
    return normalized;
  });
  return [...new Set(hosts)];
}

function parseFinishingOption(value: unknown): FinishingOption {
  if (!isRecord(value)) fail('Некорректный список отделок в файле настроек.');
  const id = value.id;
  const name = value.name;
  const meters = value.meters;
  const mode = value.mode;
  if (typeof id !== 'string' || !id.trim() ||
    typeof name !== 'string' || !name.trim() ||
    typeof meters !== 'number' || !Number.isFinite(meters) || meters < 0) {
    fail('Некорректная отделка в файле настроек.');
  }
  if (mode !== 'add' && mode !== 'min_allowance') {
    fail('Некорректный тип расчёта отделки в файле настроек.');
  }
  return { id, name, meters, mode };
}

function parseFinishingOptions(value: unknown): FinishingOption[] {
  if (!Array.isArray(value)) fail('Некорректный список отделок в файле настроек.');
  const entries: unknown[] = value;
  return entries.map(parseFinishingOption);
}

function parseSettings(value: unknown): PluginSettings {
  if (!isRecord(value)) fail('В файле отсутствуют настройки плагина.');
  const enabledModes = value.enabledModes;
  if (!isRecord(enabledModes)) fail('Некорректные режимы работы в файле настроек.');
  const githubRepo = value.githubRepo;
  if (typeof githubRepo !== 'string') fail('Некорректный репозиторий GitHub в файле настроек.');
  return {
    enabledModes: {
      knives: parseBoolean(enabledModes.knives, 'Режим ножей'),
      calculator: parseBoolean(enabledModes.calculator, 'Режим калькулятора'),
    },
    defaultMode: parseMode(value.defaultMode),
    allowedHosts: parseAllowedHosts(value.allowedHosts),
    githubRepo,
    showFloatingWidget: value.showFloatingWidget === undefined
      ? true
      : parseBoolean(value.showFloatingWidget, 'Показ виджета на странице PrintOS'),
    finishingOptions: parseFinishingOptions(value.finishingOptions),
  };
}

function parsePosition(value: unknown): WidgetPosition {
  if (!isRecord(value) ||
    typeof value.x !== 'number' || !Number.isFinite(value.x) ||
    typeof value.y !== 'number' || !Number.isFinite(value.y)) {
    fail('Некорректное положение виджета в файле настроек.');
  }
  return { x: value.x, y: value.y };
}

function parseSize(value: unknown): WidgetSize {
  if (!isRecord(value) ||
    typeof value.width !== 'number' || !Number.isFinite(value.width) ||
    typeof value.height !== 'number' || !Number.isFinite(value.height)) {
    fail('Некорректный размер виджета в файле настроек.');
  }
  return {
    width: Math.max(MIN_WIDGET_SIZE.width, value.width),
    height: Math.max(MIN_WIDGET_SIZE.height, value.height),
  };
}

const OPTIONAL_KNIFE_FIELDS = [
  'shape', 'size', 'codesPerSheet', 'codes500mDia280',
  'codes1StreamDia280', 'codes1kmDia380', 'codes1StreamDia380',
] as const;

function optionalKnifeField(value: Record<string, unknown>, field: string): string | undefined {
  const entry = value[field];
  if (entry === undefined) return undefined;
  if (typeof entry !== 'string') fail(`Некорректное поле «${field}» в справочнике ножей.`);
  return entry;
}

function parseKnife(value: unknown): KnifeRecord {
  if (!isRecord(value)) fail('Некорректная запись ножа в файле настроек.');
  const id = value.id;
  const name = value.name;
  const streams = value.streams;
  if (typeof id !== 'string' || !id.trim() ||
    typeof name !== 'string' || !name.trim() ||
    typeof streams !== 'string') {
    fail('В справочнике ножей отсутствуют обязательные поля.');
  }
  const knife: KnifeRecord = { id, name, streams };
  for (const field of OPTIONAL_KNIFE_FIELDS) {
    const entry = optionalKnifeField(value, field);
    if (entry !== undefined) knife[field] = entry;
  }
  return knife;
}

function parseKnives(value: unknown): KnifeRecord[] {
  if (!Array.isArray(value)) fail('Некорректный справочник ножей в файле настроек.');
  const entries: unknown[] = value;
  return entries.map(parseKnife);
}

export function exportSettingsBundle(
  data: SettingsBundlePayload,
): string {
  const bundle: SettingsBundle = {
    format: FORMAT,
    version: VERSION,
    exportedAt: new Date().toISOString(),
    ...data,
  };
  return JSON.stringify(bundle, null, 2);
}

export function parseSettingsBundle(raw: string): SettingsBundlePayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    fail('Не удалось прочитать файл настроек: это не корректный JSON.');
  }
  if (!isRecord(parsed)) fail('Файл настроек имеет неверный формат.');
  if (parsed.format !== FORMAT) fail('Файл не является резервной копией PrintOS Помощника.');
  if (parsed.version !== VERSION) fail('Неподдерживаемая версия файла настроек. Ожидается версия 1.');
  return {
    settings: parseSettings(parsed.settings),
    widgetPosition: parsePosition(parsed.widgetPosition),
    widgetSize: parseSize(parsed.widgetSize),
    widgetCollapsed: parseBoolean(parsed.widgetCollapsed, 'Свёрнутость панели'),
    widgetPinned: parseBoolean(parsed.widgetPinned, 'Закрепление панели'),
    ...(parsed.knives === undefined ? {} : { knives: parseKnives(parsed.knives) }),
  };
}
