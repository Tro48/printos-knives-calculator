import { fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { expect, it, vi } from 'vitest';
import { CalculatorView } from '../src/features/calculator/CalculatorView';
import type { PrintOsJobSnapshot } from '../src/shared/types/calculator';

const job: PrintOsJobSnapshot = {
  jobName: 'A.pdf',
  currentCopies: 25,
  currentMeters: 25,
  rowsPerCopy: 10,
  repeatLengthMm: 963.08,
  impositionLoaded: true,
};

it('lets the operator change rows within [minRows, maxRows], preserves inputs, and resets bounds per job', async () => {
  const applyRows = vi.fn().mockResolvedValue({ ok: true });
  const { rerender } = render(<CalculatorView snapshot={job} onApplyRows={applyRows} />);

  fireEvent.input(screen.getByLabelText('Ручьи'), { target: { value: '15' } });
  fireEvent.input(screen.getByLabelText('В ряду'), { target: { value: '5' } });
  fireEvent.input(screen.getByLabelText('Тираж (шт.)'), { target: { value: '30000' } });
  expect(screen.getByText('60')).toBeTruthy();

  const rowsInput = screen.getByLabelText<HTMLInputElement>('Ряды');
  const dec = screen.getByRole<HTMLButtonElement>('button', { name: 'Уменьшить ряды' });
  const inc = screen.getByRole<HTMLButtonElement>('button', { name: 'Увеличить ряды' });
  const submit = screen.getByRole<HTMLButtonElement>('button', { name: 'Изменить ряды' });

  expect(rowsInput.value).toBe('10');
  expect(inc.disabled).toBe(true);
  expect(submit.disabled).toBe(true);

  fireEvent.input(rowsInput, { target: { value: '4' } });
  expect(screen.getByRole('alert').textContent).toMatch(/Минимум 5/);
  expect(submit.disabled).toBe(true);

  fireEvent.input(rowsInput, { target: { value: '11' } });
  expect(screen.getByRole('alert').textContent).toMatch(/Максимум 10/);
  expect(submit.disabled).toBe(true);

  fireEvent.input(rowsInput, { target: { value: '6' } });
  expect(screen.getByText(/≈ 577,85 мм/)).toBeTruthy();
  expect(submit.disabled).toBe(false);
  fireEvent.click(submit);

  await waitFor(() => expect(applyRows).toHaveBeenCalledWith(6, expect.objectContaining({ minRows: 5, maxRows: 10 })));
  rerender(<CalculatorView snapshot={{ ...job, rowsPerCopy: 6, repeatLengthMm: 577.85 }} onApplyRows={applyRows} />);

  // Preserves operator inputs and original maxRows = 10 after row update.
  expect(screen.getByLabelText<HTMLInputElement>('Тираж (шт.)').value).toBe('30000');
  expect(screen.getByLabelText<HTMLInputElement>('Ряды').value).toBe('6');
  expect(inc.disabled).toBe(false);
  expect(dec.disabled).toBe(false);
  fireEvent.click(dec);
  expect(screen.getByLabelText<HTMLInputElement>('Ряды').value).toBe('5');
  expect(dec.disabled).toBe(true);

  // Switching to a new job resets row bounds.
  rerender(<CalculatorView snapshot={{ ...job, jobName: 'B.pdf', rowsPerCopy: 8, repeatLengthMm: 812.5 }} onApplyRows={applyRows} />);
  expect(screen.getByLabelText<HTMLInputElement>('Ряды').value).toBe('8');
  expect(screen.getByText(/5–8/)).toBeTruthy();
});
