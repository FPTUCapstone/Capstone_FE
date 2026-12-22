import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../services/update-poi-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/update-poi-api')>();
  return {
    ...actual,
    loadOpeningExceptions: vi.fn(),
    saveOpeningException: vi.fn(),
    deleteOpeningException: vi.fn(),
  };
});

import { deleteOpeningException, loadOpeningExceptions, saveOpeningException } from '../services/update-poi-api';
import { describeOpeningException, PoiOpeningExceptionsSection } from './PoiOpeningExceptionsSection';

const tet = { date: '2099-02-06', isClosed: true, openTime: null, closeTime: null, note: 'Tết' };

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('PoiOpeningExceptionsSection (UC-52 batch D)', () => {
  it('lists the upcoming special days and removes one', async () => {
    vi.mocked(loadOpeningExceptions).mockResolvedValue([tet]);
    vi.mocked(deleteOpeningException).mockResolvedValue([]);
    render(<PoiOpeningExceptionsSection poiId="42" disabled={false} />);

    expect(await screen.findByText('06/02/2099')).toBeTruthy();
    expect(screen.getByText('Đóng cửa cả ngày · Tết')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Xóa ngày 06/02/2099' }));

    expect(await screen.findByText('Chưa có ngày nghỉ đặc biệt nào sắp tới.')).toBeTruthy();
    expect(deleteOpeningException).toHaveBeenCalledWith('42', '2099-02-06');
  });

  it('saves a day with its own hours', async () => {
    vi.mocked(loadOpeningExceptions).mockResolvedValue([]);
    vi.mocked(saveOpeningException).mockResolvedValue([
      { date: '2099-02-07', isClosed: false, openTime: '09:00:00', closeTime: '11:00:00', note: null },
    ]);
    const { container } = render(<PoiOpeningExceptionsSection poiId="42" disabled={false} />);
    await screen.findByText('Chưa có ngày nghỉ đặc biệt nào sắp tới.');

    fireEvent.change(container.querySelector('input[type="date"]')!, { target: { value: '2099-02-07' } });
    fireEvent.click(screen.getByLabelText('Mở giờ riêng'));
    fireEvent.change(screen.getByLabelText('Giờ mở'), { target: { value: '09:00' } });
    fireEvent.change(screen.getByLabelText('Giờ đóng'), { target: { value: '11:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu ngày nghỉ đặc biệt' }));

    expect(await screen.findByText('Mở 09:00–11:00')).toBeTruthy();
    expect(saveOpeningException).toHaveBeenCalledWith('42', '2099-02-07', {
      isClosed: false, openTime: '09:00:00', closeTime: '11:00:00', note: null,
    });
  });

  it('refuses special hours that close before they open, without calling the API', async () => {
    vi.mocked(loadOpeningExceptions).mockResolvedValue([]);
    const { container } = render(<PoiOpeningExceptionsSection poiId="42" disabled={false} />);
    await screen.findByText('Chưa có ngày nghỉ đặc biệt nào sắp tới.');

    fireEvent.change(container.querySelector('input[type="date"]')!, { target: { value: '2099-02-07' } });
    fireEvent.click(screen.getByLabelText('Mở giờ riêng'));
    fireEvent.change(screen.getByLabelText('Giờ mở'), { target: { value: '12:00' } });
    fireEvent.change(screen.getByLabelText('Giờ đóng'), { target: { value: '09:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu ngày nghỉ đặc biệt' }));

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(saveOpeningException).not.toHaveBeenCalled();
  });

  it('describes a day', () => {
    expect(describeOpeningException(tet)).toBe('Đóng cửa cả ngày · Tết');
    expect(describeOpeningException({ ...tet, isClosed: false, openTime: '08:00:00', closeTime: '10:30:00', note: null }))
      .toBe('Mở 08:00–10:30');
  });
});
