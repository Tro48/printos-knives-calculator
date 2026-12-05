import { fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { expect, it, vi } from 'vitest';
import { CalculatorView } from '../src/features/calculator/CalculatorView';
import type { PrintOsJobSnapshot } from '../src/shared/types/calculator';

const job: PrintOsJobSnapshot = {
  jobName: 'A.pdf', currentCopies: 25, currentMeters: 25,
  rowsPerCopy: 10, repeatLengthMm: 963.08, impositionLoaded: true,
};

function enter(label: string, value: string) {
  fireEvent.input(screen.getByLabelText(label), { target: { value } });
}

it('calculates the reference order, recovers a failed apply, and clears fields for a new job', async () => {
  const apply = vi.fn().mockResolvedValueOnce({ ok: false, reason: 'Поле копий недоступно.' })
    .mockResolvedValue({ ok: true });
  const writeText = vi.fn().mockResolvedValue(undefined);
  const clipboard = vi.spyOn(window, 'navigator', 'get').mockReturnValue(
    Object.assign(Object.create(navigator) as Navigator, { clipboard: { writeText } }),
  );
  try {
    const { rerender } = render(<CalculatorView snapshot={job} onApplyCopies={apply} />);
    enter('Количество ручьев', '15');
    enter('Этикеток в ряду', '5');
    enter('Тираж по заявке (шт.)', '30000');
    fireEvent.click(screen.getByLabelText(/Матовая ламинация/));
    fireEvent.click(screen.getByLabelText(/3D отделка/));
    enter('Доп. надбавка (м)', '15');
    expect(screen.getByText('160').closest('.result-head')?.textContent).toContain('Копий на печать');
    const applyButton = screen.getByRole<HTMLButtonElement>('button', { name: 'Применить тираж' });
    fireEvent.click(applyButton);
    expect(apply).toHaveBeenCalledWith(160);
    fireEvent.click(await screen.findByRole('button', { name: 'Скопировать результат' }));
    expect(writeText).toHaveBeenCalledWith('160');
    fireEvent.click(applyButton);
    expect(await screen.findByText(/Тираж применён/)).toBeTruthy();
    rerender(<CalculatorView snapshot={{ ...job, jobName: null }} onApplyCopies={apply} />);
    rerender(<CalculatorView snapshot={{ ...job, currentCopies: 160 }} onApplyCopies={apply} />);
    expect(screen.getByText('750')).toBeTruthy();
    rerender(<CalculatorView snapshot={{ ...job, jobName: 'B.pdf' }} onApplyCopies={apply} />);
    expect(screen.getByLabelText<HTMLInputElement>('Тираж по заявке (шт.)').value).toBe('');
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
  fireEvent.click(screen.getByRole('button', { name: 'Считать из задания' }));
  await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/считать/i));
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Считать из задания' }).disabled).toBe(false);
  enter('Этикеток в ряду', '2.5');
  const field = screen.getByLabelText('Этикеток в ряду');
  expect(field.getAttribute('aria-invalid')).toBe('true');
  expect(document.getElementById(field.getAttribute('aria-describedby')!)?.textContent).toMatch(/целое/i);
});

it('keeps a pending write exclusive when the operator edits the quantity', async () => {
  let finish: ((result: { ok: boolean }) => void) | undefined;
  const apply = () => new Promise<{ ok: boolean }>((resolve) => { finish = resolve; });
  render(<CalculatorView snapshot={job} onApplyCopies={apply} />);
  enter('Количество ручьев', '1');
  enter('Этикеток в ряду', '1');
  enter('Тираж по заявке (шт.)', '100');
  fireEvent.click(screen.getByRole('button', { name: 'Применить тираж' }));
  enter('Тираж по заявке (шт.)', '500');
  expect(screen.getByRole<HTMLButtonElement>('button', { name: /Примен/ }).disabled).toBe(true);
  finish?.({ ok: true });
  await waitFor(() => expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Применить тираж' }).disabled).toBe(false));
  expect(screen.queryByText(/Тираж применён/)).toBeNull();
});

it('keeps the job hint and incomplete result compact and groups inputs before results', () => {
  const { rerender } = render(<CalculatorView snapshot={null} />);
  expect(screen.queryByRole('heading')).toBeNull();
  expect(screen.getByText(/странице задания PrintOS/i).classList.contains('muted')).toBe(true);
  expect(screen.getByText('Нет данных оттиска.').closest('.calc-side')).toBeTruthy();
  expect(screen.getByLabelText('Количество ручьев').closest('.calc-inputs')).toBeTruthy();
  rerender(<CalculatorView snapshot={job} />);
  expect(screen.getByText('Введите параметры.').closest('.result')).toBeTruthy();
  expect(screen.getByText('A.pdf').closest('.calc-side')).toBeTruthy();
});
