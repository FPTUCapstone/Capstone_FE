import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { VndAmountInput } from './VndAmountInput';

afterEach(() => cleanup());

function Harness({ initial = '', error, announceError = true }: { initial?: string; error?: string | null; announceError?: boolean }) {
  const [value, setValue] = useState(initial);
  return (
    <div>
      <label htmlFor="price-field">Tổng giá (VND)</label>
      <VndAmountInput
        id="price-field"
        value={value}
        onValueChange={setValue}
        error={error}
        announceError={announceError}
        placeholder="VD: 1.500.000"
      />
    </div>
  );
}

describe('VndAmountInput', () => {
  it('renders a numeric text input without native number spinners and formats full VND values', () => {
    render(<Harness />);
    const input = screen.getByLabelText('Tổng giá (VND)') as HTMLInputElement;
    expect(input.type).toBe('text');
    expect(input.inputMode).toBe('numeric');

    fireEvent.change(input, { target: { value: '5800000' } });
    expect(input.value).toBe('5.800.000');

    fireEvent.change(input, { target: { value: '9.999.999.999 VND' } });
    expect(input.value).toBe('9.999.999.999');
  });

  it('preserves malformed pasted values so form validation can reject them explicitly', () => {
    render(<Harness />);
    const input = screen.getByLabelText('Tổng giá (VND)') as HTMLInputElement;

    fireEvent.change(input, { target: { value: '1000000.5' } });
    expect(input.value).toBe('1000000.5');

    fireEvent.change(input, { target: { value: '-100' } });
    expect(input.value).toBe('-100');
  });

  it('prevents typing non-digit keys like e, -, +, and dot while letting digits and navigation pass', () => {
    render(<Harness initial="650" />);
    const input = screen.getByLabelText('Tổng giá (VND)') as HTMLInputElement;

    expect(fireEvent.keyDown(input, { key: 'e' })).toBe(false);
    expect(fireEvent.keyDown(input, { key: '-' })).toBe(false);
    expect(fireEvent.keyDown(input, { key: '.' })).toBe(false);
    expect(fireEvent.keyDown(input, { key: '5' })).toBe(true);
    expect(fireEvent.keyDown(input, { key: 'Backspace' })).toBe(true);
    expect(fireEvent.keyDown(input, { key: 'v', ctrlKey: true })).toBe(true);
  });

  it('deletes the digit before a thousand-separator dot when Backspace is pressed right after the dot', () => {
    render(<Harness initial="5.800.000" />);
    const input = screen.getByLabelText('Tổng giá (VND)') as HTMLInputElement;
    input.setSelectionRange(2, 2); // right after "5."

    fireEvent.keyDown(input, { key: 'Backspace' });
    expect(input.value).toBe('800.000');
  });

  it('exposes accessible error semantics with aria-invalid and aria-describedby', () => {
    render(<Harness initial="0" error="Tổng giá phải lớn hơn 0 VND." />);
    const input = screen.getByLabelText('Tổng giá (VND)') as HTMLInputElement;
    expect(input.getAttribute('aria-invalid')).toBe('true');
    const errorId = input.getAttribute('aria-describedby');
    expect(errorId).toBeTruthy();
    const alert = screen.getByRole('alert');
    expect(alert.id).toBe(errorId);
    expect(alert.textContent).toBe('Tổng giá phải lớn hơn 0 VND.');
  });
});
