import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, expect, it, vi } from 'vitest';
import { CalculatorView } from '../src/features/calculator/CalculatorView';
import { getDefaultValue, setStorage } from '../src/shared/storage/storageClient';
import type { PrintOsJobSnapshot } from '../src/shared/types/calculator';

const job: PrintOsJobSnapshot = {
  jobName: 'A.pdf', currentCopies: 25, currentMeters: 25,
  rowsPerCopy: 10, repeatLengthMm: 963.08, impositionLoaded: true,
};

function enter(label: string, value: string) {
  fireEvent.input(screen.getByLabelText(label), { target: { value } });
}

afterEach(() => act(() => setStorage('settings', getDefaultValue('settings'))));

it('calculates the reference order, recovers a failed apply, and clears fields for a new job', async () => {
  const apply = vi.fn().mockResolvedValueOnce({ ok: false, reason: 'Поле копий недоступно.' })
    .mockResolvedValue({ ok: true });
  const writeText = vi.fn().mockResolvedValue(undefined);
  const clipboard = vi.spyOn(window, 'navigator', 'get').mockReturnValue(
    Object.assign(Object.create(navigator) as Navigator, { clipboard: { writeText } }),
  );
  try {
    const { rerender } = render(<CalculatorView snapshot={job} onApplyCopies={apply} />);
    enter('Ручьи', '15');
    enter('В ряду', '5');
    enter('Тираж (шт.)', '30000');
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Матовая ламинация' }));
    fireEvent.click(screen.getByRole('checkbox', { name: '3D отделка' }));
    enter('Доп. (м)', '15');
    const bar = screen.getByText('160').closest<HTMLElement>('.result-bar')!;
    expect(within(bar).getByText('750 шт/копия · 153,5232 м')).toBeTruthy();
    const applyButton = within(bar).getByRole<HTMLButtonElement>('button', { name: 'Применить тираж' });
    expect(applyButton.title).toBe('Применить тираж');
    expect(applyButton.textContent).toBe('');
    expect(applyButton.querySelector('path')?.getAttribute('d')).toBe('M5 13l4 4L19 7');
    fireEvent.click(applyButton);
    expect(apply).toHaveBeenCalledWith(160);
    fireEvent.click(await screen.findByRole('button', { name: 'Скопировать результат' }));
    expect(writeText).toHaveBeenCalledWith('160');
    fireEvent.click(applyButton);
    expect(await screen.findByText(/Тираж применён/)).toBeTruthy();
    rerender(<CalculatorView snapshot={{ ...job, jobName: null }} onApplyCopies={apply} />);
    rerender(<CalculatorView snapshot={{ ...job, currentCopies: 160 }} onApplyCopies={apply} />);
    expect(screen.getByText('160')).toBeTruthy();
    rerender(<CalculatorView snapshot={{ ...job, jobName: 'B.pdf' }} onApplyCopies={apply} />);
    expect(screen.getByLabelText<HTMLInputElement>('Тираж (шт.)').value).toBe('');
    expect(screen.getByLabelText<HTMLInputElement>(/Матовая ламинация/).checked).toBe(false);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Применить тираж' }).disabled).toBe(true);
  } finally {
    clipboard.mockRestore();
  }
});

it('offers a read retry and associates invalid operator input with a correction', async () => {
  const read = vi.fn().mockRejectedValue(new Error());
  render(<CalculatorView snapshot={{ ...job, impositionLoaded: false, rowsPerCopy: null }}
    onReadFromJob={read} />);
  fireEvent.click(screen.getByRole('button', { name: 'Считать' }));
  await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/считать/i));
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Считать' }).disabled).toBe(false);
  enter('В ряду', '2.5');
  const field = screen.getByLabelText('В ряду');
  expect(field.getAttribute('aria-invalid')).toBe('true');
  expect(document.getElementById(field.getAttribute('aria-describedby')!)?.textContent).toMatch(/целое/i);
});

it('keeps a pending write exclusive when the operator edits the quantity', async () => {
  let finish: ((result: { ok: boolean }) => void) | undefined;
  const apply = () => new Promise<{ ok: boolean }>((resolve) => { finish = resolve; });
  render(<CalculatorView snapshot={job} onApplyCopies={apply} />);
  enter('Ручьи', '1');
  enter('В ряду', '1');
  enter('Тираж (шт.)', '100');
  fireEvent.click(screen.getByRole('button', { name: 'Применить тираж' }));
  enter('Тираж (шт.)', '500');
  expect(screen.getByRole<HTMLButtonElement>('button', { name: /Примен/ }).disabled).toBe(true);
  finish?.({ ok: true });
  await waitFor(() => expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Применить тираж' }).disabled).toBe(false));
  expect(screen.queryByText(/Тираж применён/)).toBeNull();
});

it('shows one job summary and a compact prompt until the quantity is available', () => {
  const { rerender } = render(<CalculatorView snapshot={null} />);
  expect(screen.queryByRole('heading')).toBeNull();
  expect(screen.getByText('На странице задания PrintOS подключается автоматически.')).toBeTruthy();
  expect(screen.getByText('Нет данных оттиска.').closest('.result-bar')).toBeTruthy();
  expect(screen.getByLabelText('Ручьи').closest('.calc-inputs')).toBeTruthy();
  rerender(<CalculatorView snapshot={job} />);
  expect(screen.getByText('Введите параметры.').closest('.result-bar')).toBeTruthy();
  const summary = screen.getByRole('region', { name: 'Задание PrintOS' });
  expect(within(summary).getByText('A.pdf')).toBeTruthy();
  expect(summary.textContent).toMatch(/10 ряд.* · 963,08 мм/);
  expect(within(summary).queryByRole('button')).toBeNull();
});

it('tracks checked finishing rules by ID across settings changes and resets them on a new job', async () => {
  const settings = getDefaultValue('settings');
  const foil = { id: 'foil', name: 'Фольга', meters: 42, mode: 'add' } as const;
  await setStorage('settings', { ...settings, finishingOptions: [foil] });
  const { rerender } = render(<CalculatorView snapshot={job} />);
  enter('Ручьи', '15');
  enter('В ряду', '5');
  enter('Тираж (шт.)', '30000');
  expect(screen.getByText('51')).toBeTruthy();
  const checkbox = await screen.findByRole('checkbox', { name: 'Фольга' });
  expect(screen.getAllByRole('checkbox')).toEqual([checkbox]);
  fireEvent.click(checkbox);
  expect(screen.getByText('94')).toBeTruthy();
  await act(() => setStorage('settings', { ...settings, finishingOptions: [{ ...foil, name: 'Золото', meters: 10 }] }));
  expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Золото' }).checked).toBe(true);
  expect(screen.getByText('61')).toBeTruthy();
  rerender(<CalculatorView snapshot={{ ...job, jobName: 'B.pdf' }} />);
  expect((await screen.findByRole<HTMLInputElement>('checkbox', { name: 'Золото' })).checked).toBe(false);
  await act(() => setStorage('settings', { ...settings, finishingOptions: [] }));
  expect(screen.queryByRole('group', { name: 'Отделка' })).toBeNull();
  expect(screen.queryByRole('checkbox')).toBeNull();
});
