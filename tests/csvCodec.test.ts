import { describe, expect, it } from 'vitest';
import {
  CSV_HEADERS,
  decodeCsvBuffer,
  exportKnivesToCsv,
  importKnivesFromCsv,
} from '../src/features/knives/csvCodec';
import type { KnifeRecord } from '../src/shared/types/knife';

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.length);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

const trickyKnife: KnifeRecord = {
  id: 'ignored-on-import',
  name: 'HP-1; "тест"\nвторая строка',
  streams: '15',
  shape: 'квадрат',
  size: '15х15',
  codesPerSheet: '810',
  codes500mDia280: '394875',
  codes1StreamDia280: '26325',
  codes1kmDia380: '789750',
  codes1StreamDia380: '52650',
};

describe('csvCodec: export format', () => {
  it('writes UTF-8 BOM, Russian headers and semicolon delimiters', () => {
    const csv = exportKnivesToCsv([trickyKnife]);

    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv.slice(1).startsWith(CSV_HEADERS.join(';'))).toBe(true);
    expect(CSV_HEADERS[0]).toBe('НОЖ');
    expect(csv).toContain('Количество кодов в 1 ручье при диаметре 380');
  });

  it('quotes fields containing semicolons, quotes or newlines and doubles quotes', () => {
    const csv = exportKnivesToCsv([trickyKnife]);

    expect(csv).toContain('"HP-1; ""тест""\nвторая строка"');
    expect(csv.split('\r\n')).toHaveLength(2);
  });
});

describe('csvCodec: round trip', () => {
  it('exports and imports the same record with every column intact', () => {
    const csv = exportKnivesToCsv([trickyKnife]);
    const records = importKnivesFromCsv(csv);

    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      name: trickyKnife.name,
      streams: trickyKnife.streams,
      shape: trickyKnife.shape,
      size: trickyKnife.size,
      codesPerSheet: trickyKnife.codesPerSheet,
      codes500mDia280: trickyKnife.codes500mDia280,
      codes1StreamDia280: trickyKnife.codes1StreamDia280,
      codes1kmDia380: trickyKnife.codes1kmDia380,
      codes1StreamDia380: trickyKnife.codes1StreamDia380,
    });
  });
});

describe('csvCodec: formula injection', () => {
  it('prefixes dangerous leading characters without changing normal values', () => {
    const csv = exportKnivesToCsv([
      { ...trickyKnife, name: '=1+1', streams: '+cmd', shape: '-1', size: '@SUM' },
    ]);
    const dataRow = csv.split('\r\n')[1] ?? '';

    expect(dataRow.startsWith("'=1+1;'+cmd;'-1;'@SUM;")).toBe(true);
  });

  it('leaves normal values unchanged', () => {
    const csv = exportKnivesToCsv([
      { ...trickyKnife, name: 'HP-42', streams: '12', shape: 'круг' },
    ]);

    expect(csv.split('\r\n')[1]?.startsWith('HP-42;12;круг;')).toBe(true);
  });
});

describe('csvCodec: import delimiter detection', () => {
  it('auto-detects comma-delimited input', () => {
    const csv = [
      'НОЖ,Количество ручьев,Форма стикера',
      'HP-42,12,круг',
    ].join('\r\n');

    const [record] = importKnivesFromCsv(csv);

    expect(record?.name).toBe('HP-42');
    expect(record?.streams).toBe('12');
    expect(record?.shape).toBe('круг');
  });

  it('keeps semicolons inside quoted comma-delimited fields', () => {
    const csv = 'НОЖ,Количество ручьев\r\n"HP;42",12';

    const [record] = importKnivesFromCsv(csv);

    expect(record?.name).toBe('HP;42');
    expect(record?.streams).toBe('12');
  });
});

describe('csvCodec: decoding', () => {
  it('decodes Windows-1251 Cyrillic buffers', () => {
    const cp1251 = Uint8Array.from([
      0xcd, 0xce, 0xc6, 0x3b, 0xcf, 0xf0, 0xe8, 0xe2, 0xe5, 0xf2,
    ]);

    expect(decodeCsvBuffer(toArrayBuffer(cp1251))).toBe('НОЖ;Привет');
  });

  it('decodes UTF-8 and strips the BOM', () => {
    const utf8 = new TextEncoder().encode('\uFEFFНОЖ;Привет');

    expect(decodeCsvBuffer(toArrayBuffer(utf8))).toBe('НОЖ;Привет');
  });
});

describe('csvCodec: import row filtering', () => {
  it('skips blank rows and draft rows with an empty НОЖ column', () => {
    const csv = [
      'НОЖ;Количество ручьев;Форма стикера',
      'HP-1;15;квадрат',
      '',
      '   ',
      ';7;круг',
      'HP-2;12;',
    ].join('\r\n');

    const records = importKnivesFromCsv(csv);

    expect(records.map((record) => record.name)).toEqual(['HP-1', 'HP-2']);
    expect(records[1]?.streams).toBe('12');
    expect(records[1]?.shape).toBeUndefined();
  });

  it('returns an empty array for empty or BOM-only input', () => {
    expect(importKnivesFromCsv('')).toEqual([]);
    expect(importKnivesFromCsv('   \r\n')).toEqual([]);
    expect(importKnivesFromCsv('\uFEFF')).toEqual([]);
  });
});
