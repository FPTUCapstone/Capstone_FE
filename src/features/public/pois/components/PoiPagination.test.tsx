import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PoiPagination } from './PoiPagination';

afterEach(cleanup);

describe('PoiPagination', () => {
  it('supports inline editable page jump without a separate jump button', () => {
    const onPageChange = vi.fn();
    render(<PoiPagination page={2} totalPages={10} onPageChange={onPageChange} />);

    expect(screen.queryByRole('button', { name: 'Đi' })).toBeNull();

    const input = screen.getByLabelText('Đến trang') as HTMLInputElement;
    expect(input.value).toBe('4');

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: '' } });
    expect(input.value).toBe('');

    fireEvent.change(input, { target: { value: '11' } });
    fireEvent.submit(input.closest('form')!);
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(onPageChange).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: '7' } });
    fireEvent.submit(input.closest('form')!);
    expect(onPageChange).toHaveBeenCalledWith(7);
  });
});
