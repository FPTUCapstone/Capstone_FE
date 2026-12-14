import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { TripLodgingField } from '../components/TripLodgingField';

describe('TripLodgingField', () => {
  afterEach(() => {
    cleanup();
  });

  it('shows empty state with route explanation and opens picker on click', () => {
    const onOpenPicker = vi.fn();
    render(
      <TripLodgingField
        lodging={null}
        returnToStart={true}
        disabled={false}
        onOpenPicker={onOpenPicker}
        onClear={vi.fn()}
      />,
    );

    expect(screen.getByText(/Mọi ngày đi và về điểm xuất phát/)).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Bỏ chọn' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Chọn nơi ở/i }));
    expect(onOpenPicker).toHaveBeenCalledTimes(1);
  });

  it('shows selected lodging name, lodging route summary, and clear/change actions', () => {
    const onOpenPicker = vi.fn();
    const onClear = vi.fn();
    render(
      <TripLodgingField
        lodging={{
          label: 'Khách sạn Biển Xanh',
          latitude: 16.062,
          longitude: 108.246,
          stayPoiId: 3801,
        }}
        returnToStart={false}
        disabled={false}
        onOpenPicker={onOpenPicker}
        onClear={onClear}
      />,
    );

    expect(screen.getByText('Khách sạn Biển Xanh')).toBeDefined();
    expect(screen.getByText(/Ngày 1: Xuất phát → Nơi ở/)).toBeDefined();
    expect(screen.getByText(/Ngày cuối: Nơi ở → Điểm kết thúc/)).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Bỏ chọn' }));
    expect(onClear).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Đổi/i }));
    expect(onOpenPicker).toHaveBeenCalledTimes(1);
  });
});
