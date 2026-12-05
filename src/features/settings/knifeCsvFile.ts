import type { KnifeRecord } from '../../shared/types/knife';
import { CSV_HEADERS, decodeCsvBuffer, exportKnivesToCsv, importKnivesFromCsv } from '../knives/csvCodec';

export function downloadKnives(knives: KnifeRecord[]) {
  const file = new Blob([exportKnivesToCsv(knives)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  try {
    link.href = url;
    link.download = 'knives.csv';
    link.click();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

export async function readKnifeFile(file: File): Promise<KnifeRecord[]> {
  const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(file);
  });
  const text = decodeCsvBuffer(buffer);
  const records = importKnivesFromCsv(text);
  if (!records.length && text.trim() !== CSV_HEADERS.join(';')) {
    throw new Error('В CSV нет записей. Проверьте столбец «НОЖ» и выберите файл снова.');
  }
  return records;
}
