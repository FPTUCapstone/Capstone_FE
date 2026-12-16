import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TripDayHoursEditor } from '../components/TripDayHoursEditor';

describe('TripDayHoursEditor', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders N day rows with date span, computed duration, and applies Day 1 hours to all days', () => {
    const onChangeDay = vi.fn();
    const onApplyDay1ToAll = vi.fn();

    render(
      <TripDayHoursEditor
        startDate="2026-12-21"
        dayCount={3}
        dayHours={[
          { startTime: '08:00', endTime: '20:00' },
          { startTime: '09:00', endTime: '18:00' },
          { startTime: '08:30', endTime: '17:30' },
        ]}
        onChangeDay={onChangeDay}
        onApplyDay1ToAll={onApplyDay1ToAll}
      />,
    );

    expect(screen.getByText(/21\/12 – 23\/12/)).toBeDefined();
    expect(screen.getByText('12 giờ')).toBeDefined();
    expect(screen.getAllByText('9 giờ')).toHaveLength(2);

    fireEvent.change(screen.getByLabelText('Giờ bắt đầu Ngày 2'), {
      target: { value: '07:30' },
    });
    expect(onChangeDay).toHaveBeenCalledWith(1, { startTime: '07:30', endTime: '18:00' });

    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng giờ Ngày 1 cho tất cả các ngày' }));
    expect(onApplyDay1ToAll).toHaveBeenCalledTimes(1);
  });

  it('shows inline validation error for overnight or out-of-range day windows', () => {
    render(
      <TripDayHoursEditor
        startDate="2026-12-21"
        dayCount={2}
        dayHours={[
          { startTime: '20:00', endTime: '08:00' },
          { startTime: '05:00', endTime: '22:00' },
        ]}
        onChangeDay={vi.fn()}
        onApplyDay1ToAll={vi.fn()}
      />,
    );

    expect(screen.getByText(/cùng ngày/i)).toBeDefined();
    expect(screen.getByText(/tối đa 16 giờ/i)).toBeDefined();
  });
});
