import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_POI_DETAIL_JSON } from './fixtures/admin-poi-detail.fixture';
import type { AdminPoiDetail } from './types/update-poi';

const { loadPoiDetailMock, loadCatalogueMock, submitPoiVisitTipsMock, submitPoiUpdateMock } = vi.hoisted(() => ({
  loadPoiDetailMock: vi.fn(),
  loadCatalogueMock: vi.fn(),
  submitPoiVisitTipsMock: vi.fn(),
  submitPoiUpdateMock: vi.fn(),
}));

vi.mock('./services/update-poi-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./services/update-poi-api')>();
  return { ...actual, loadPoiDetail: loadPoiDetailMock, submitPoiVisitTips: submitPoiVisitTipsMock, submitPoiUpdate: submitPoiUpdateMock, loadOpeningExceptions: async () => [] };
});
vi.mock('@/features/admin/create-poi/services/poi-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/admin/create-poi/services/poi-api')>();
  return { ...actual, loadCatalogue: loadCatalogueMock };
});

import { UpdatePoiApiError } from './services/update-poi-api';
import { UpdatePoiPage } from './UpdatePoiPage';

const detail = (patch: Partial<AdminPoiDetail> = {}): AdminPoiDetail => ({ ...(JSON.parse(ADMIN_POI_DETAIL_JSON) as AdminPoiDetail), ...patch });
const catalogue = { categories: [{ id: 3, name: 'Beach' }], tags: [{ id: 1, name: 'Family' }, { id: 4, name: 'Sunset' }] };
const NEW_VERSION = '2026-12-12T08:00:00.7654321+00:00';

beforeEach(() => {
  vi.clearAllMocks();
  loadPoiDetailMock.mockResolvedValue(detail({ visitTips: null }));
  loadCatalogueMock.mockResolvedValue(catalogue);
});

const ready = async () => {
  render(<UpdatePoiPage poiId="42" role="Staff" />);
  await screen.findByDisplayValue('My Khe Beach');
  return screen.getByRole('textbox', { name: /Nội dung/ });
};

describe('UpdatePoiPage visit tips card', () => {
  it('saves the tips on their own endpoint with the current version and never submits the main form', async () => {
    submitPoiVisitTipsMock.mockResolvedValue(detail({ visitTips: 'Đi buổi sáng.', updatedAtUtc: NEW_VERSION }));
    const textarea = await ready();

    fireEvent.change(textarea, { target: { value: '  Đi buổi sáng.  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu mẹo tham quan' }));

    expect(await screen.findByText('Đã lưu mẹo tham quan.')).toBeTruthy();
    expect(submitPoiVisitTipsMock).toHaveBeenCalledWith('42', {
      visitTips: 'Đi buổi sáng.',
      expectedUpdatedAtUtc: detail().updatedAtUtc,
    });
    expect(submitPoiUpdateMock).not.toHaveBeenCalled();
  });

  it('blocks text over the limit without calling the backend', async () => {
    const textarea = await ready();

    fireEvent.change(textarea, { target: { value: 'a'.repeat(1001) } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu mẹo tham quan' }));

    expect(await screen.findByText('Mẹo tham quan tối đa 1000 ký tự.')).toBeTruthy();
    expect(submitPoiVisitTipsMock).not.toHaveBeenCalled();
  });

  it('shows the error when the version is stale', async () => {
    submitPoiVisitTipsMock.mockRejectedValue(new UpdatePoiApiError('stale', 409));
    const textarea = await ready();

    fireEvent.change(textarea, { target: { value: 'Mẹo mới' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu mẹo tham quan' }));

    await waitFor(() => expect(screen.getAllByRole('alert').length).toBeGreaterThan(0));
  });
});
