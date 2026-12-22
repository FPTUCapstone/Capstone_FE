import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_POI_DETAIL_JSON } from './fixtures/admin-poi-detail.fixture';
import type { AdminPoiDetail } from './types/update-poi';

const { loadPoiDetailMock, loadCatalogueMock } = vi.hoisted(() => ({ loadPoiDetailMock: vi.fn(), loadCatalogueMock: vi.fn() }));

vi.mock('./services/update-poi-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./services/update-poi-api')>();
  return { ...actual, loadPoiDetail: loadPoiDetailMock, loadOpeningExceptions: async () => [] };
});
vi.mock('@/features/admin/create-poi/services/poi-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/features/admin/create-poi/services/poi-api')>();
  return { ...actual, loadCatalogue: loadCatalogueMock };
});

import { UpdatePoiApiError } from './services/update-poi-api';
import { UpdatePoiPage } from './UpdatePoiPage';

const detail = (patch: Partial<AdminPoiDetail> = {}): AdminPoiDetail => ({ ...(JSON.parse(ADMIN_POI_DETAIL_JSON) as AdminPoiDetail), ...patch });
const catalogue = { categories: [{ id: 3, name: 'Beach' }, { id: 5, name: 'Museum' }], tags: [{ id: 1, name: 'Family' }, { id: 4, name: 'Sunset' }, { id: 9, name: 'Food' }] };

beforeEach(() => {
  vi.clearAllMocks();
  loadPoiDetailMock.mockResolvedValue(detail());
  loadCatalogueMock.mockResolvedValue(catalogue);
});

const ready = async (role: 'Staff' | 'Administrator' = 'Staff') => {
  render(<UpdatePoiPage poiId="42" role={role} />);
  await screen.findByDisplayValue('My Khe Beach');
};

describe('UpdatePoiPage load', () => {
  it('shows a loading state, then prefills the form from GET detail and catalogue names', async () => {
    render(<UpdatePoiPage poiId="42" role="Staff" />);
    expect(screen.getByRole('status').textContent).toMatch(/Đang tải/i);
    await screen.findByDisplayValue('My Khe Beach');
    expect(loadPoiDetailMock).toHaveBeenCalledWith('42', expect.anything());
    expect((screen.getByLabelText(/^Danh mục/) as HTMLSelectElement).value).toBe('3');
    expect(screen.getByDisplayValue('Vo Nguyen Giap, Da Nang')).toBeTruthy();
    expect(screen.getByDisplayValue('16.061234')).toBeTruthy();
    expect(screen.getByDisplayValue('108.247654')).toBeTruthy();
    expect(screen.getByDisplayValue('90')).toBeTruthy();
    // tag names come from the catalogue because GET only returns tagIds
    expect(screen.getByRole('button', { name: 'Xóa Family' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Xóa Sunset' })).toBeTruthy();
  });

  it('does not render the fake map picker; latitude/longitude inputs are the real source', async () => {
    await ready();
    expect(screen.queryByText(/drag pin/i)).toBeNull();
    expect((screen.getByLabelText(/Vĩ độ/) as HTMLInputElement).disabled).toBe(false);
    expect((screen.getByLabelText(/Kinh độ/) as HTMLInputElement).disabled).toBe(false);
  });

  it.each(['Staff', 'Administrator'] as const)('is editable for %s', async (role) => {
    await ready(role);
    expect((screen.getByLabelText(/Tên địa điểm/) as HTMLInputElement).disabled).toBe(false);
    expect((screen.getByLabelText(/^Danh mục/) as HTMLSelectElement).disabled).toBe(false);
  });

  it('disables only the category field when the POI has a provider link', async () => {
    loadPoiDetailMock.mockResolvedValue(detail({ commercialLinks: { hasProviderLink: true, commercialServiceCount: 0 } }));
    await ready();
    expect((screen.getByLabelText(/^Danh mục/) as HTMLSelectElement).disabled).toBe(true);
    expect((screen.getByLabelText(/Tên địa điểm/) as HTMLInputElement).disabled).toBe(false);
    expect(screen.getByText(/Không thể đổi danh mục/i)).toBeTruthy();
  });

  it('disables category when there are commercial services', async () => {
    loadPoiDetailMock.mockResolvedValue(detail({ commercialLinks: { hasProviderLink: false, commercialServiceCount: 2 } }));
    await ready();
    expect((screen.getByLabelText(/^Danh mục/) as HTMLSelectElement).disabled).toBe(true);
  });

  it('renders Inactive POIs read-only with a notice', async () => {
    loadPoiDetailMock.mockResolvedValue(detail({ status: 'Inactive' }));
    await ready('Administrator');
    expect(screen.getByRole('status', { name: /chỉ xem/i })).toBeTruthy();
    for (const control of [
      screen.getByLabelText(/Tên địa điểm/) as HTMLInputElement,
      screen.getByLabelText(/^Danh mục/) as HTMLSelectElement,
      screen.getByLabelText(/Vĩ độ/) as HTMLInputElement,
    ]) {
      expect(control.disabled).toBe(true);
    }
    expect(screen.queryByRole('button', { name: /Ngừng hoạt động/i })).toBeNull();
  });

  it('shows the reference area from GET references', async () => {
    await ready();
    const area = screen.getByRole('region', { name: /Các liên kết hiện tại/i });
    expect(within(area).getByText(/Lịch trình đang hoạt động/).textContent).toContain('Lịch trình đang hoạt động: 3');
    expect(within(area).getByText(/Tuyến đường đang hoạt động/).textContent).toContain('Tuyến đường đang hoạt động: 1');
    expect(within(area).getByText(/Đặt chỗ đang xử lý/).textContent).toContain('Đặt chỗ đang xử lý: 0');
  });

  it('offers Deactivate only to Administrators on Active POIs', async () => {
    await ready('Administrator');
    expect(screen.getByRole('button', { name: /Ngừng hoạt động/i })).toBeTruthy();
  });

  it('hides Deactivate from Staff', async () => {
    await ready('Staff');
    expect(screen.queryByRole('button', { name: /Ngừng hoạt động/i })).toBeNull();
  });
});

describe('UpdatePoiPage load failures', () => {
  const failWith = async (error: unknown) => {
    loadPoiDetailMock.mockRejectedValue(error);
    render(<UpdatePoiPage poiId="42" role="Staff" />);
    return screen.findByRole('alert');
  };

  it('401 asks to sign in again', async () => {
    const alert = await failWith(new UpdatePoiApiError('unauthenticated', 401));
    expect(within(alert).getByRole('link', { name: /Đăng nhập/i })).toBeTruthy();
  });

  it('403 shows the permission message and no form', async () => {
    const alert = await failWith(new UpdatePoiApiError('forbidden', 403));
    expect(alert.textContent).toMatch(/quyền/i);
    expect(screen.queryByLabelText(/Tên địa điểm/)).toBeNull();
  });

  it('404 says the POI no longer exists and links back to the catalogue', async () => {
    const alert = await failWith(new UpdatePoiApiError('poiNotFound', 404));
    expect(alert.textContent).toMatch(/không còn tồn tại/i);
    expect(screen.getByRole('link', { name: /Về danh sách địa điểm/i }).getAttribute('href')).toBe('/admin/catalogue/points-of-interest');
  });

  it('503 offers retry which reloads', async () => {
    const alert = await failWith(new UpdatePoiApiError('unavailable', 503));
    expect(alert.textContent).toMatch(/hiện chưa thể xử lý/i);
    loadPoiDetailMock.mockResolvedValue(detail());
    fireEvent.click(within(alert).getByRole('button', { name: /Thử lại/i }));
    await screen.findByDisplayValue('My Khe Beach');
  });

  it('catalogue failure blocks editing instead of showing an empty category list', async () => {
    loadCatalogueMock.mockRejectedValue(new Error('down'));
    render(<UpdatePoiPage poiId="42" role="Staff" />);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/danh mục/i);
    await waitFor(() => expect(screen.queryByLabelText(/Tên địa điểm/)).toBeNull());
  });
});
