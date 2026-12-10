import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { cheapestIndexes, MAX_COMPARE } from './compareHelpers';
import { PriceCompareDialog } from './PriceCompareDialog';
import { PriceCompareTray } from './PriceCompareTray';
import { useCompareSelection } from './useCompareSelection';

describe('cheapestIndexes', () => {
  it('returns the position of the lowest value', () => {
    expect(cheapestIndexes([900, 700, 800])).toEqual([1]);
  });

  it('returns every position when the lowest value is tied', () => {
    expect(cheapestIndexes([700, 900, 700])).toEqual([0, 2]);
  });

  it('ignores missing values', () => {
    expect(cheapestIndexes([null, 500, undefined, 400])).toEqual([3]);
  });

  it('marks nothing when fewer than two values exist or all are equal', () => {
    expect(cheapestIndexes([500])).toEqual([]);
    expect(cheapestIndexes([null, 500, null])).toEqual([]);
    expect(cheapestIndexes([500, 500, 500])).toEqual([]);
    expect(cheapestIndexes([])).toEqual([]);
  });
});

describe('useCompareSelection', () => {
  it('adds and removes items by id, keeping the order they were chosen', () => {
    const { result } = renderHook(() => useCompareSelection<string>());

    act(() => result.current.toggle('b', 'Tour B'));
    act(() => result.current.toggle('a', 'Tour A'));
    expect(result.current.items).toEqual(['Tour B', 'Tour A']);
    expect(result.current.isSelected('a')).toBe(true);

    act(() => result.current.toggle('b', 'Tour B'));
    expect(result.current.items).toEqual(['Tour A']);
    expect(result.current.isSelected('b')).toBe(false);
  });

  it('refuses a fourth item and reports that it is full', () => {
    const { result } = renderHook(() => useCompareSelection<string>());

    for (const id of ['1', '2', '3', '4']) act(() => result.current.toggle(id, `Tour ${id}`));

    expect(MAX_COMPARE).toBe(3);
    expect(result.current.count).toBe(3);
    expect(result.current.isFull).toBe(true);
    expect(result.current.isSelected('4')).toBe(false);
  });

  it('lets a chosen item be removed while full, and clears everything', () => {
    const { result } = renderHook(() => useCompareSelection<string>());
    for (const id of ['1', '2', '3']) act(() => result.current.toggle(id, id));

    act(() => result.current.toggle('2', '2'));
    expect(result.current.isFull).toBe(false);

    act(() => result.current.clear());
    expect(result.current.count).toBe(0);
  });
});

describe('PriceCompareTray', () => {
  it('is hidden while nothing is chosen', () => {
    const { container } = render(<PriceCompareTray count={0} noun="tour" onOpen={vi.fn()} onClear={vi.fn()} />);

    expect(container.textContent).toBe('');
  });

  it('asks for a second item before comparing', () => {
    const onOpen = vi.fn();
    render(<PriceCompareTray count={1} noun="tour" onOpen={onOpen} onClear={vi.fn()} />);

    expect(screen.getByRole('status').textContent).toContain('Đã chọn 1/3 tour để so sánh');
    expect(screen.getByRole('status').textContent).toContain('chọn ít nhất 2');
    const compare = screen.getByRole('button', { name: 'So sánh' }) as HTMLButtonElement;
    expect(compare.disabled).toBe(true);
  });

  it('opens the comparison from two items and can clear the choice', () => {
    const onOpen = vi.fn();
    const onClear = vi.fn();
    render(<PriceCompareTray count={2} noun="tour" onOpen={onOpen} onClear={onClear} />);

    fireEvent.click(screen.getByRole('button', { name: 'So sánh' }));
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ chọn' }));

    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onClear).toHaveBeenCalledTimes(1);
  });
});

describe('PriceCompareDialog', () => {
  const columns = [
    { id: 'a', title: 'Tour A', subtitle: 'Đà Nẵng' },
    { id: 'b', title: 'Tour B' },
  ];
  const rows = [
    { label: 'Giá từ', values: ['1.000.000 ₫', '800.000 ₫'], bestIndexes: [1] },
    { label: 'Thời lượng', values: ['2 ngày', '2 ngày'] },
  ];

  it('shows the columns and rows and marks only the cheapest cell', () => {
    render(<PriceCompareDialog title="So sánh tour" columns={columns} rows={rows} onClose={vi.fn()} />);

    expect(screen.getByRole('dialog', { name: 'So sánh tour' })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: /Tour A/ })).toBeTruthy();
    expect(screen.getByRole('rowheader', { name: 'Giá từ' })).toBeTruthy();
    expect(screen.getAllByText('Rẻ nhất')).toHaveLength(1);

    const best = screen.getByText('800.000 ₫').closest('td');
    expect(best?.getAttribute('data-best')).toBe('true');
    expect(screen.getByText('1.000.000 ₫').closest('td')?.getAttribute('data-best')).toBeNull();
  });

  it('shows the basis of the comparison when given', () => {
    render(<PriceCompareDialog title="So sánh tour" columns={columns} rows={rows} note="Chỉ so sánh trong TripMate." onClose={vi.fn()} />);

    expect(screen.getByText('Chỉ so sánh trong TripMate.')).toBeTruthy();
  });

  it('closes from the close button and from Escape', () => {
    const onClose = vi.fn();
    render(<PriceCompareDialog title="So sánh tour" columns={columns} rows={rows} onClose={onClose} />);

    fireEvent.click(screen.getByRole('button', { name: 'Đóng bảng so sánh' }));
    fireEvent.keyDown(document, { key: 'Escape' });

    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
