import React, { useRef, useState } from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TimeInputField } from '../components/TimeInputField';

function Harness({
  initial = '08:00',
  align,
  disabled,
  onChangeSpy,
}: {
  initial?: string;
  align?: 'left' | 'right';
  disabled?: boolean;
  onChangeSpy?: (next: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState(initial);
  const [open, setOpen] = useState(false);
  return (
    <TimeInputField
      containerRef={ref}
      id="t"
      label="Giờ bắt đầu Ngày 1"
      placeholder="08:00"
      popoverLabel="Bảng chọn giờ Ngày 1"
      clockLabel="Mở bảng chọn thời gian bắt đầu Ngày 1"
      value={value}
      isOpen={open}
      quickTimes={['08:00', '09:00']}
      align={align}
      disabled={disabled}
      onOpen={() => setOpen(true)}
      onClose={() => setOpen(false)}
      onChange={(next) => {
        onChangeSpy?.(next);
        setValue(next);
      }}
    />
  );
}

const input = () => screen.getByLabelText('Giờ bắt đầu Ngày 1') as HTMLInputElement;

describe('TimeInputField', () => {
  afterEach(() => cleanup());

  it('adds the colon while typing four digits', () => {
    render(<Harness initial="" />);
    fireEvent.change(input(), { target: { value: '0800' } });
    expect(input().value).toBe('08:00');
  });

  it('keeps an invalid time as typed so the field error can explain it', () => {
    render(<Harness />);
    fireEvent.change(input(), { target: { value: '25:00' } });
    expect(input().value).toBe('25:00');
  });

  it('keeps 830 while typing and completes it to 08:30 when the field is left', () => {
    render(<Harness initial="" />);
    fireEvent.change(input(), { target: { value: '830' } });
    expect(input().value).toBe('830');
    fireEvent.blur(input());
    expect(input().value).toBe('08:30');
  });

  it('does not call onChange on blur when the time is already complete', () => {
    const spy = vi.fn();
    render(<Harness onChangeSpy={spy} />);
    fireEvent.blur(input());
    expect(spy).not.toHaveBeenCalled();
  });

  it('opens the picker from the clock button and from the field', () => {
    render(<Harness />);
    expect(screen.queryByRole('region', { name: 'Bảng chọn giờ Ngày 1' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Mở bảng chọn thời gian bắt đầu Ngày 1' }));
    expect(screen.getByRole('region', { name: 'Bảng chọn giờ Ngày 1' })).toBeDefined();
    cleanup();

    render(<Harness />);
    fireEvent.click(input());
    expect(screen.getByRole('region', { name: 'Bảng chọn giờ Ngày 1' })).toBeDefined();
  });

  it('sets the time from the hour and minute lists and from a quick time', () => {
    render(<Harness />);
    fireEvent.click(input());
    const popover = screen.getByRole('region', { name: 'Bảng chọn giờ Ngày 1' });
    fireEvent.change(within(popover).getByLabelText('Chọn giờ'), { target: { value: '09' } });
    fireEvent.change(within(popover).getByLabelText('Chọn phút'), { target: { value: '30' } });
    expect(input().value).toBe('09:30');

    fireEvent.click(within(popover).getByRole('button', { name: '08:00' }));
    expect(input().value).toBe('08:00');
    expect(screen.queryByRole('region', { name: 'Bảng chọn giờ Ngày 1' })).toBeNull();
  });

  it('opens the picker towards the right for align="left" and towards the left otherwise', () => {
    render(<Harness align="left" />);
    fireEvent.click(input());
    const left = screen.getByRole('region', { name: 'Bảng chọn giờ Ngày 1' }).className.split(/\s+/);
    expect(left).toContain('left-0');
    expect(left).not.toContain('right-0');
    cleanup();

    render(<Harness />);
    fireEvent.click(input());
    const right = screen.getByRole('region', { name: 'Bảng chọn giờ Ngày 1' }).className.split(/\s+/);
    expect(right).toContain('right-0');
  });

  it('disables the field and the clock button', () => {
    render(<Harness disabled />);
    expect(input().disabled).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Mở bảng chọn thời gian bắt đầu Ngày 1' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });
});
