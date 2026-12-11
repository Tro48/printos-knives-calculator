import { fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { expect, it, vi } from 'vitest';
import { CalculatorView } from '../src/features/calculator/CalculatorView';
import type { PrintOsJobSnapshot } from '../src/shared/types/calculator';

const job: PrintOsJobSnapshot = {
  jobName: 'CutJob.pdf',
  currentCopies: 25,
  currentMeters: 25,
  rowsPerCopy: 10,
  repeatLengthMm: 963.08,
  impositionLoaded: true,
};

it('starts empty, accepts only numbers, and applies CUT to LeadOut or LeadIn only on button click', async () => {
  const applyCut = vi
    .fn()
    .mockResolvedValueOnce({ ok: true })
    .mockResolvedValueOnce({ ok: true })
    .mockResolvedValueOnce({ ok: false, reason: 'В текущем задании отсутствуют настройки CUT.' });

  const { rerender } = render(<CalculatorView snapshot={job} onApplyCut={applyCut} />);

  const input = screen.getByLabelText<HTMLInputElement>('Добавить CUT');
  const modeCheckbox = screen.getByRole<HTMLInputElement>('checkbox', { name: 'Реж.' });
  const addButton = screen.getByRole<HTMLButtonElement>('button', { name: 'Записать CUT' });

  expect(input.value).toBe('');
  expect(modeCheckbox.checked).toBe(false);
  expect(addButton.disabled).toBe(true);
  expect(addButton.textContent).toBe('');
  expect(addButton.querySelector('svg')).toBeTruthy();

  fireEvent.input(input, { target: { value: '15abc' } });
  expect(input.value).toBe('15');
  expect(addButton.disabled).toBe(false);

  // Typing or pressing Enter must not submit automatically; only clicking the button applies.
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(applyCut).not.toHaveBeenCalled();

  fireEvent.click(addButton);
  await waitFor(() => expect(applyCut).toHaveBeenCalledWith(15, false));
  expect(await screen.findByText('Выводимые листы: 15.')).toBeTruthy();

  fireEvent.click(modeCheckbox);
  expect(modeCheckbox.checked).toBe(true);
  fireEvent.input(input, { target: { value: '4' } });
  fireEvent.click(addButton);
  await waitFor(() => expect(applyCut).toHaveBeenCalledWith(4, true));
  expect(await screen.findByText('Вводимые листы: 4.')).toBeTruthy();

  fireEvent.click(addButton);
  await waitFor(() =>
    expect(screen.getByRole('alert').textContent).toMatch(/отсутствуют настройки CUT/i),
  );

  // Switching to a new job resets CUT input and "Реж." checkbox.
  rerender(<CalculatorView snapshot={{ ...job, jobName: 'NextJob.pdf' }} onApplyCut={applyCut} />);
  expect(screen.getByLabelText<HTMLInputElement>('Добавить CUT').value).toBe('');
  expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Реж.' }).checked).toBe(false);
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Записать CUT' }).disabled).toBe(true);
});
