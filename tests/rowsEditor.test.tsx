import { act, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, expect, it, vi } from 'vitest';
import { CalculatorView } from '../src/features/calculator/CalculatorView';
import { getDefaultValue, setStorage } from '../src/shared/storage/storageClient';
import type { PrintOsJobSnapshot } from '../src/shared/types/calculator';

const job: PrintOsJobSnapshot = {
  jobName: 'A.pdf',
  currentCopies: 25,
  currentMeters: 25,
  rowsPerCopy: 10,
  repeatLengthMm: 963.08,
  impositionLoaded: true,
};

afterEach(() => act(() => setStorage('jobMaxRows', getDefaultValue('jobMaxRows'))));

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

it('renders a fixed loading skeleton before imposition loads and strips letters from rows input', async () => {
  const applyRows = vi.fn().mockResolvedValue({ ok: true });
  const { container, rerender } = render(
    <CalculatorView snapshot={{ ...job, impositionLoaded: false, rowsPerCopy: null, repeatLengthMm: null }}
      readingImposition onApplyRows={applyRows} />,
  );

  const skeleton = container.querySelector('.rows-editor--skeleton');
  expect(skeleton).toBeTruthy();
  expect(skeleton?.classList.contains('rows-editor--loading')).toBe(true);
  expect(screen.queryByLabelText('Ряды')).toBeNull();

  rerender(<CalculatorView snapshot={job} onApplyRows={applyRows} />);
  expect(container.querySelector('.rows-editor--skeleton')).toBeNull();
  const rowsInput = screen.getByLabelText<HTMLInputElement>('Ряды');
  fireEvent.input(rowsInput, { target: { value: '6abc' } });
  expect(rowsInput.value).toBe('6');
});

it('recalculates copies from baseline by default without checkbox and restores cached maxRows', async () => {
  await setStorage('jobMaxRows', [{ jobName: 'Saved.pdf', maxRows: 10 }]);
  const applyRows = vi.fn().mockResolvedValue({ ok: true });
  const savedJob: PrintOsJobSnapshot = {
    jobName: 'Saved.pdf',
    currentCopies: 160,
    currentMeters: 154,
    rowsPerCopy: 10,
    repeatLengthMm: 963.08,
    impositionLoaded: true,
  };

  const { rerender } = render(<CalculatorView snapshot={savedJob} onApplyRows={applyRows} />);
  expect(screen.queryByRole('checkbox', { name: 'Пересчитать копии' })).toBeNull();

  fireEvent.input(screen.getByLabelText('Ряды'), { target: { value: '6' } });
  expect(screen.getByText(/≈ 270 коп\./)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Изменить ряды' }));

  await waitFor(() => expect(applyRows).toHaveBeenCalledWith(6, expect.objectContaining({ minRows: 5, maxRows: 10 }), 270));
  rerender(<CalculatorView snapshot={{ ...savedJob, rowsPerCopy: 6, repeatLengthMm: 577.85, currentCopies: 270 }} onApplyRows={applyRows} />);

  // Changing back to 10 in the same session keeps baseline (160, 10) -> returns 160 without rounding drift.
  fireEvent.input(screen.getByLabelText('Ряды'), { target: { value: '10' } });
  expect(screen.getByText(/≈ 160 коп\./)).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Изменить ряды' }));
  await waitFor(() => expect(applyRows).toHaveBeenLastCalledWith(10, expect.objectContaining({ maxRows: 10 }), 160));

  // Cached maxRows allows increasing from 6 on fresh mount; calculator inputs skip automatic copy updates.
  rerender(<CalculatorView snapshot={{ ...savedJob, jobName: 'Other.pdf', rowsPerCopy: 6, repeatLengthMm: 577.85, currentCopies: 270 }} onApplyRows={applyRows} />);
  await setStorage('jobMaxRows', [{ jobName: 'Saved.pdf', maxRows: 10 }]);
  rerender(<CalculatorView snapshot={{ ...savedJob, rowsPerCopy: 6, repeatLengthMm: 577.85, currentCopies: 270 }} onApplyRows={applyRows} />);
  await screen.findByText(/5–10/);
  fireEvent.input(screen.getByLabelText('Ручьи'), { target: { value: '15' } });
  fireEvent.input(screen.getByLabelText('Ряды'), { target: { value: '8' } });
  fireEvent.click(screen.getByRole('button', { name: 'Изменить ряды' }));
  await waitFor(() => expect(applyRows).toHaveBeenLastCalledWith(8, expect.objectContaining({ maxRows: 10 })));
});
