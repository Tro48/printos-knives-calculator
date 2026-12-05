import type { KnifeRecord } from '../../shared/types/knife';

export const KNIFE_FIELDS: ReadonlyArray<[Exclude<keyof KnifeRecord, 'id'>, string]> = [
  ['name', 'НОЖ'],
  ['streams', 'Количество ручьев'],
  ['shape', 'Форма стикера'],
  ['size', 'Размер для стикеров'],
  ['codesPerSheet', 'Кодов на листе'],
  ['codes500mDia280', 'Кодов в 500 м (Ø 280 мм)'],
  ['codes1StreamDia280', 'Кодов в 1 ручье (Ø 280 мм)'],
  ['codes1kmDia380', 'Кодов в 1 км (Ø 380 мм)'],
  ['codes1StreamDia380', 'Кодов в 1 ручье (Ø 380 мм)'],
];
