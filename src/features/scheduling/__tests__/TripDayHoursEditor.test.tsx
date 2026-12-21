import React from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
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

  describe('time pickers (non-technical users do not have to type HH:mm)', () => {
    const renderEditor = (props: Partial<React.ComponentProps<typeof TripDayHoursEditor>> = {}) => {
      const onChangeDay = vi.fn();
      render(
        <TripDayHoursEditor
          startDate="2026-12-21"
          dayCount={2}
          dayHours={[
            { startTime: '08:00', endTime: '20:00' },
            { startTime: '09:00', endTime: '18:00' },
          ]}
          onChangeDay={onChangeDay}
          onApplyDay1ToAll={vi.fn()}
          {...props}
        />,
      );
      return onChangeDay;
    };
    const clock = (name: string) => screen.getByRole('button', { name: `Mở bảng chọn thời gian ${name}` });
    const picker = (name: string) => screen.getByRole('region', { name: `Bảng chọn giờ ${name}` });

    it('offers an hour list, a minute list and quick times for every start and end field', () => {
      const onChangeDay = renderEditor();

      fireEvent.click(clock('bắt đầu Ngày 2'));
      const popover = picker('bắt đầu Ngày 2');
      fireEvent.change(within(popover).getByLabelText('Chọn giờ'), { target: { value: '07' } });
      expect(onChangeDay).toHaveBeenLastCalledWith(1, { startTime: '07:00', endTime: '18:00' });
      fireEvent.change(within(popover).getByLabelText('Chọn phút'), { target: { value: '30' } });
      expect(onChangeDay).toHaveBeenLastCalledWith(1, { startTime: '09:30', endTime: '18:00' });

      fireEvent.click(within(popover).getByRole('button', { name: '06:00' }));
      expect(onChangeDay).toHaveBeenLastCalledWith(1, { startTime: '06:00', endTime: '18:00' });
      expect(screen.queryByRole('region', { name: 'Bảng chọn giờ bắt đầu Ngày 2' })).toBeNull();

      fireEvent.click(clock('kết thúc Ngày 1'));
      fireEvent.click(within(picker('kết thúc Ngày 1')).getByRole('button', { name: '11:30' }));
      expect(onChangeDay).toHaveBeenLastCalledWith(0, { startTime: '08:00', endTime: '11:30' });
    });

    it('opens the picker from the field itself and keeps one picker open at a time', () => {
      renderEditor();

      fireEvent.click(screen.getByLabelText('Giờ bắt đầu Ngày 1'));
      expect(screen.getAllByRole('region', { name: /Bảng chọn giờ/ })).toHaveLength(1);

      fireEvent.click(screen.getByLabelText('Giờ kết thúc Ngày 2'));
      const open = screen.getAllByRole('region', { name: /Bảng chọn giờ/ });
      expect(open).toHaveLength(1);
      expect(open[0].getAttribute('aria-label')).toBe('Bảng chọn giờ kết thúc Ngày 2');
    });

    it('closes the picker on Escape and on a click outside', () => {
      renderEditor();

      fireEvent.click(clock('bắt đầu Ngày 1'));
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(screen.queryByRole('region', { name: /Bảng chọn giờ/ })).toBeNull();

      fireEvent.click(clock('bắt đầu Ngày 1'));
      fireEvent.mouseDown(document.body);
      expect(screen.queryByRole('region', { name: /Bảng chọn giờ/ })).toBeNull();
    });

    it('adds the colon while typing and leaves an invalid hour as typed', () => {
      const onChangeDay = renderEditor();

      fireEvent.change(screen.getByLabelText('Giờ kết thúc Ngày 1'), { target: { value: '0830' } });
      expect(onChangeDay).toHaveBeenLastCalledWith(0, { startTime: '08:00', endTime: '08:30' });

      fireEvent.change(screen.getByLabelText('Giờ bắt đầu Ngày 1'), { target: { value: '25:00' } });
      expect(onChangeDay).toHaveBeenLastCalledWith(0, { startTime: '25:00', endTime: '20:00' });
    });

    it('keeps each picker on screen: start opens to the right, end opens to the left', () => {
      renderEditor();

      fireEvent.click(clock('bắt đầu Ngày 1'));
      expect(picker('bắt đầu Ngày 1').className.split(/\s+/)).toContain('left-0');
      fireEvent.click(clock('kết thúc Ngày 1'));
      expect(picker('kết thúc Ngày 1').className.split(/\s+/)).toContain('right-0');
    });

    it('disables the fields and clock buttons while the form is busy', () => {
      renderEditor({ disabled: true });

      expect((screen.getByLabelText('Giờ bắt đầu Ngày 1') as HTMLInputElement).disabled).toBe(true);
      expect((clock('bắt đầu Ngày 1') as HTMLButtonElement).disabled).toBe(true);
    });
  });
});
