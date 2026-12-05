import type { KnifeRecord } from '../../shared/types/knife';

type CsvField = keyof Pick<
  KnifeRecord,
  | 'name'
  | 'streams'
  | 'shape'
  | 'size'
  | 'codesPerSheet'
  | 'codes500mDia280'
  | 'codes1StreamDia280'
  | 'codes1kmDia380'
  | 'codes1StreamDia380'
>;

interface CsvColumn {
  header: string;
  field: CsvField;
}

const CSV_COLUMNS: readonly CsvColumn[] = [
  { header: 'НОЖ', field: 'name' },
  { header: 'Количество ручьев', field: 'streams' },
  { header: 'Форма стикера', field: 'shape' },
  { header: 'Размер для стикеров', field: 'size' },
  { header: 'Количество кодов на листе', field: 'codesPerSheet' },
  {
    header: 'Количество кодов в 500 м диаметр ролика 280 мм',
    field: 'codes500mDia280',
  },
  {
    header: 'Количество кодов в 1 ручье при диаметре 280',
    field: 'codes1StreamDia280',
  },
  {
    header: 'Количество кодов в километре диаметр 380 мм',
    field: 'codes1kmDia380',
  },
  {
    header: 'Количество кодов в 1 ручье при диаметре 380',
    field: 'codes1StreamDia380',
  },
];

export const CSV_HEADERS: readonly string[] = CSV_COLUMNS.map(
  (column) => column.header,
);

const DEFAULT_INDICES: Record<CsvField, number> = {
  name: 0,
  streams: 1,
  shape: 2,
  size: 3,
  codesPerSheet: 4,
  codes500mDia280: 5,
  codes1StreamDia280: 6,
  codes1kmDia380: 7,
  codes1StreamDia380: 8,
};

function normalizeHeader(value: string): string {
  return value.replace(/^\uFEFF/, '').trim().toLowerCase();
}

const HEADER_TO_FIELD: ReadonlyMap<string, CsvField> = new Map(
  CSV_COLUMNS.map((column): [string, CsvField] => [
    normalizeHeader(column.header),
    column.field,
  ]),
);

function escapeCsvField(value: string): string {
  const safe = /^[\t\r ]*[=+\-@]/.test(value) ? `'${value}` : value;
  if (/[;"\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function exportKnivesToCsv(knives: readonly KnifeRecord[]): string {
  const lines = [CSV_HEADERS.map(escapeCsvField).join(';')];

  for (const knife of knives) {
    const fields = CSV_COLUMNS.map((column) =>
      escapeCsvField(knife[column.field] ?? ''),
    );
    lines.push(fields.join(';'));
  }

  return `\uFEFF${lines.join('\r\n')}`;
}

function decodeWindows1251(buffer: ArrayBuffer): string {
  try {
    return new TextDecoder('windows-1251').decode(buffer);
  } catch {
    return new TextDecoder('utf-8').decode(buffer);
  }
}

export function decodeCsvBuffer(buffer: ArrayBuffer): string {
  let utf8: string | null = null;
  try {
    utf8 = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    utf8 = null;
  }

  if (utf8 !== null && !utf8.includes('\uFFFD')) {
    return utf8.replace(/^\uFEFF/, '');
  }

  return decodeWindows1251(buffer).replace(/^\uFEFF/, '');
}

function detectDelimiter(text: string): ';' | ',' {
  const firstLine = text.split(/\r?\n/).find((line) => line.trim() !== '') ?? '';
  let inQuotes = false;
  let semicolons = 0;
  let commas = 0;

  for (let index = 0; index < firstLine.length; index += 1) {
    const char = firstLine[index];
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes && char === ';') {
      semicolons += 1;
    } else if (!inQuotes && char === ',') {
      commas += 1;
    }
  }

  return semicolons >= commas ? ';' : ',';
}

function parseCsvRows(text: string, delimiter: ';' | ','): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];

    if (inQuotes) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          field += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === delimiter) {
      row.push(field);
      field = '';
    } else if (char === '\r' || char === '\n') {
      if (char === '\r' && text[index + 1] === '\n') {
        index += 1;
      }
      row.push(field);
      field = '';
      rows.push(row);
      row = [];
    } else {
      field += char;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows;
}

function isHeaderRow(row: readonly string[]): boolean {
  const firstCell = normalizeHeader(row[0] ?? '');
  if (firstCell === 'нож') {
    return true;
  }
  return row.filter((cell) => HEADER_TO_FIELD.has(normalizeHeader(cell))).length >= 2;
}

function buildHeaderIndices(row: readonly string[]): Record<CsvField, number> {
  const indices: Record<CsvField, number> = {
    name: -1,
    streams: -1,
    shape: -1,
    size: -1,
    codesPerSheet: -1,
    codes500mDia280: -1,
    codes1StreamDia280: -1,
    codes1kmDia380: -1,
    codes1StreamDia380: -1,
  };

  row.forEach((cell, index) => {
    const field = HEADER_TO_FIELD.get(normalizeHeader(cell));
    if (field && indices[field] === -1) {
      indices[field] = index;
    }
  });

  if (indices.name === -1) {
    indices.name = 0;
  }
  if (indices.streams === -1) {
    indices.streams = 1;
  }

  return indices;
}

function readField(row: readonly string[], index: number): string {
  return index >= 0 ? (row[index] ?? '').trim() : '';
}

function readOptionalField(row: readonly string[], index: number): string | undefined {
  const value = readField(row, index);
  return value === '' ? undefined : value;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function createId(name: string, position: number, usedIds: Set<string>): string {
  const slug = slugify(name);
  const base = slug === '' ? `knife-${position + 1}` : `knife-${slug}`;
  let id = base;
  let suffix = 2;

  while (usedIds.has(id)) {
    id = `${base}-${suffix}`;
    suffix += 1;
  }
  usedIds.add(id);
  return id;
}

export function importKnivesFromCsv(text: string): KnifeRecord[] {
  const source = text.replace(/^\uFEFF/, '');
  if (source.trim() === '') {
    return [];
  }

  const rows = parseCsvRows(source, detectDelimiter(source));
  if (rows.length === 0) {
    return [];
  }

  const firstRow = rows[0] ?? [];
  const hasHeader = isHeaderRow(firstRow);
  const indices = hasHeader ? buildHeaderIndices(firstRow) : DEFAULT_INDICES;
  const records: KnifeRecord[] = [];
  const usedIds = new Set<string>();

  for (let rowIndex = hasHeader ? 1 : 0; rowIndex < rows.length; rowIndex += 1) {
    const row = rows[rowIndex];
    if (!row || row.every((cell) => cell.trim() === '')) {
      continue;
    }

    const name = readField(row, indices.name);
    if (name === '') {
      continue;
    }

    records.push({
      id: createId(name, records.length, usedIds),
      name,
      streams: readField(row, indices.streams),
      shape: readOptionalField(row, indices.shape),
      size: readOptionalField(row, indices.size),
      codesPerSheet: readOptionalField(row, indices.codesPerSheet),
      codes500mDia280: readOptionalField(row, indices.codes500mDia280),
      codes1StreamDia280: readOptionalField(row, indices.codes1StreamDia280),
      codes1kmDia380: readOptionalField(row, indices.codes1kmDia380),
      codes1StreamDia380: readOptionalField(row, indices.codes1StreamDia380),
    });
  }

  return records;
}
