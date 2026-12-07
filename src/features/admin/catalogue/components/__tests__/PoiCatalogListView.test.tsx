import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { loadPoiManagementMock } = vi.hoisted(() => ({ loadPoiManagementMock: vi.fn() }));

vi.mock('../../services/poi-management-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../services/poi-management-api')>();
  return { ...actual, loadPoiManagement: loadPoiManagementMock };
});

import { PoiManagementApiError } from '../../services/poi-management-api';
import type { PoiManagementResponse } from '../../types/poi-management';
import { PoiCatalogListView } from '../PoiCatalogListView';

function response(overrides: Partial<PoiManagementResponse> = {}): PoiManagementResponse {
  return {
    page: 1,
    pageSize: 20,
    totalCount: 2,
    totalPages: 1,
    metadata: {
      categories: [
        { id: 7, name: 'Attraction' },
        { id: 8, name: 'Empty category' },
      ],
    },
    items: [
      {
        id: '9007199254740993',
        name: 'Marble Mountains',
        categoryId: 7,
        categoryName: 'Attraction',
        address: null,
        latitude: 16.003,
        longitude: 108.264,
        status: 'Active',
        openingHours: [],
      },
      {
        id: '9223372036854775807',
        name: 'Historic Museum',
        categoryId: 7,
        categoryName: 'Attraction',
        address: 'Hai Chau, Da Nang',
        latitude: 16.067,
        longitude: 108.22,
        status: 'Inactive',
        openingHours: [
          { dayOfWeek: 0, openTime: null, closeTime: null, isClosed: true },
          { dayOfWeek: 1, openTime: '08:00:00', closeTime: '17:00:00.0000001', isClosed: false },
        ],
      },
    ],
    ...overrides,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, reject, resolve };
}

function fullPage(prefix: string, offset = 0) {
  const source = response().items[0];
  return Array.from({ length: 20 }, (_, index) => ({
    ...source,
    id: String(offset + index + 1),
    name: `${prefix} ${index + 1}`,
  }));
}

async function renderSuccess(value = response()) {
  loadPoiManagementMock.mockResolvedValueOnce(value);
  render(<PoiCatalogListView />);
  await screen.findByText(value.items[0]?.name ?? 'Chưa có địa điểm nào');
}

describe('PoiCatalogListView (Screen #16)', () => {
  beforeEach(() => {
    loadPoiManagementMock.mockReset();
  });

  it('loads once on mount and announces an honest loading state before rendering the response', async () => {
    const pending = deferred<PoiManagementResponse>();
    loadPoiManagementMock.mockReturnValueOnce(pending.promise);
    render(<PoiCatalogListView />);

    expect(screen.getByRole('status').textContent).toContain('Đang tải danh sách địa điểm');
    expect(screen.queryByText('Chưa có địa điểm nào')).toBeNull();
    expect(loadPoiManagementMock).toHaveBeenCalledWith({ page: 1, pageSize: 20 }, expect.any(AbortSignal));

    pending.resolve(response());
    expect(await screen.findByText('Marble Mountains')).toBeTruthy();
  });

  it('renders exact string IDs, Active/Inactive, null address, honest hours and the unchanged Preview affordance', async () => {
    await renderSuccess();

    expect(screen.getByText('#9007199254740993')).toBeTruthy();
    expect(screen.getByText('#9223372036854775807')).toBeTruthy();
    expect(screen.getByText('Chưa có địa chỉ')).toBeTruthy();
    expect(screen.getByText('Chưa có giờ hoạt động')).toBeTruthy();
    expect(screen.getByText(/Chủ nhật: Đóng cửa/)).toBeTruthy();
    expect(screen.getByText(/Thứ Hai: 08:00:00–17:00:00.0000001/)).toBeTruthy();
    expect(screen.getAllByText('Đang hoạt động').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('Ngừng hoạt động').length).toBeGreaterThanOrEqual(2);
    // Creation is Staff-only; Administrator retains the approved editing actions.
    expect(screen.queryByRole('link', { name: /Tạo địa điểm mới/i })).toBeNull();
    expect(screen.getByRole('link', { name: /Xem trước Marble Mountains/i }).getAttribute('href')).toBe('/pois/9007199254740993');
    expect(screen.queryByText(/Remove/i)).toBeNull();
  });

  describe('Create New POI role gating (P2-TM39-1)', () => {
    it('shows exactly one Create New POI link for Staff', async () => {
      loadPoiManagementMock.mockResolvedValueOnce(response());
      render(<PoiCatalogListView role="Staff" />);
      await screen.findByText('Marble Mountains');

      expect(screen.getAllByRole('link', { name: /Tạo địa điểm mới/i })[0].getAttribute('href')).toBe(
        '/admin/catalogue/points-of-interest/new',
      );
    });

    it('hides Create New POI for Administrator (clicking it previously caused Access Denied)', async () => {
      loadPoiManagementMock.mockResolvedValueOnce(response());
      render(<PoiCatalogListView role="Administrator" />);
      await screen.findByText('Marble Mountains');

      expect(screen.queryByRole('link', { name: /Tạo địa điểm mới/i })).toBeNull();
    });
  });

  it('uses complete metadata for category choices and fetches only when search is explicitly submitted', async () => {
    await renderSuccess();
    const category = screen.getByRole('combobox', { name: 'Danh mục' });
    expect(within(category).getByRole('option', { name: 'Empty category' })).toBeTruthy();

    const searchbox = screen.getByRole('searchbox', { name: 'Tìm địa điểm tham quan' });
    fireEvent.change(searchbox, {
      target: { value: '  museum  ' },
    });
    expect(loadPoiManagementMock).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Tìm kiếm' })).toBeTruthy();

    loadPoiManagementMock.mockResolvedValueOnce(response({ items: [response().items[1]], totalCount: 1 }));
    fireEvent.submit(searchbox.closest('form')!);
    await waitFor(() => expect(loadPoiManagementMock).toHaveBeenLastCalledWith(
      { page: 1, pageSize: 20, search: 'museum' }, expect.any(AbortSignal),
    ));
  });

  it('submits category and status filters at page one, resets them, and preserves submitted filters while paging', async () => {
    await renderSuccess(response({ totalCount: 40, totalPages: 2, items: fullPage('Initial') }));

    loadPoiManagementMock.mockResolvedValueOnce(response());
    fireEvent.change(screen.getByRole('combobox', { name: 'Danh mục' }), { target: { value: '7' } });
    await waitFor(() => expect(loadPoiManagementMock).toHaveBeenLastCalledWith(
      { page: 1, pageSize: 20, categoryId: 7 }, expect.any(AbortSignal),
    ));

    loadPoiManagementMock.mockResolvedValueOnce(response({ totalCount: 40, totalPages: 2, items: fullPage('Filtered') }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Trạng thái' }), { target: { value: 'Inactive' } });
    await waitFor(() => expect(loadPoiManagementMock).toHaveBeenLastCalledWith(
      { page: 1, pageSize: 20, categoryId: 7, status: 'Inactive' }, expect.any(AbortSignal),
    ));

    loadPoiManagementMock.mockResolvedValueOnce(response({
      page: 2, totalCount: 40, totalPages: 2, items: fullPage('Filtered page two', 20),
    }));
    fireEvent.click(await screen.findByRole('button', { name: 'Trang tiếp theo' }));
    await waitFor(() => expect(loadPoiManagementMock).toHaveBeenLastCalledWith(
      { page: 2, pageSize: 20, categoryId: 7, status: 'Inactive' }, expect.any(AbortSignal),
    ));

    loadPoiManagementMock.mockResolvedValueOnce(response());
    fireEvent.click(screen.getAllByRole('button', { name: 'Xóa bộ lọc' })[0]);
    await waitFor(() => expect(loadPoiManagementMock).toHaveBeenLastCalledWith(
      { page: 1, pageSize: 20 }, expect.any(AbortSignal),
    ));
  });

  it('ignores an obsolete response after a newer filter request wins', async () => {
    await renderSuccess();
    const older = deferred<PoiManagementResponse>();
    const newer = deferred<PoiManagementResponse>();
    loadPoiManagementMock.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);

    fireEvent.change(screen.getByRole('combobox', { name: 'Danh mục' }), { target: { value: '7' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Trạng thái' }), { target: { value: 'Inactive' } });
    newer.resolve(response({ items: [{ ...response().items[1], name: 'Newest result' }], totalCount: 1 }));
    expect(await screen.findByText('Newest result')).toBeTruthy();

    older.resolve(response({ items: [{ ...response().items[0], name: 'Obsolete result' }], totalCount: 1 }));
    await waitFor(() => expect(screen.queryByText('Obsolete result')).toBeNull());
    expect(screen.getByText('Newest result')).toBeTruthy();
  });

  it('invalidates the current request synchronously before the replacement effect starts', async () => {
    await renderSuccess();
    const obsolete = deferred<PoiManagementResponse>();
    const replacement = deferred<PoiManagementResponse>();
    loadPoiManagementMock.mockReturnValueOnce(obsolete.promise).mockReturnValueOnce(replacement.promise);

    fireEvent.change(screen.getByRole('combobox', { name: 'Danh mục' }), { target: { value: '7' } });
    const status = screen.getByRole('combobox', { name: 'Trạng thái' });
    await act(async () => {
      fireEvent.change(status, { target: { value: 'Inactive' } });
      obsolete.resolve(response({
        items: [{ ...response().items[0], name: 'Obsolete transition result' }],
        totalCount: 1,
      }));
      await Promise.resolve();
    });

    expect(screen.queryByText('Obsolete transition result')).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('Đang tải danh sách địa điểm');
  });

  it('distinguishes catalogue empty, filtered no-results and a representable page beyond the end', async () => {
    await renderSuccess(response({ totalCount: 0, totalPages: 0, items: [] }));
    expect(screen.getByText('Chưa có địa điểm nào')).toBeTruthy();

    loadPoiManagementMock.mockResolvedValueOnce(response({ totalCount: 0, totalPages: 0, items: [] }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Trạng thái' }), { target: { value: 'Inactive' } });
    expect(await screen.findByText('Không tìm thấy địa điểm phù hợp với bộ lọc')).toBeTruthy();

    loadPoiManagementMock.mockResolvedValueOnce(response({
      totalCount: 60, totalPages: 3, items: fullPage('First page'),
    }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Xóa bộ lọc' })[0]);
    await screen.findByRole('button', { name: 'Trang tiếp theo' });
    loadPoiManagementMock.mockResolvedValueOnce(response({
      page: 2, totalCount: 60, totalPages: 3, items: fullPage('Second page', 20),
    }));
    fireEvent.click(screen.getByRole('button', { name: 'Trang tiếp theo' }));
    await waitFor(() => expect(loadPoiManagementMock).toHaveBeenLastCalledWith(
      { page: 2, pageSize: 20 }, expect.any(AbortSignal),
    ));
    loadPoiManagementMock.mockResolvedValueOnce(response({ page: 3, totalCount: 2, totalPages: 1, items: [] }));
    fireEvent.click(await screen.findByRole('button', { name: 'Trang tiếp theo' }));
    expect(await screen.findByText('Trang này không có kết quả')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Trang trước' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Về trang đầu' })).toBeTruthy();
  });

  it('treats an empty total on page two as beyond-page rather than an empty catalogue', async () => {
    await renderSuccess(response({ totalCount: 40, totalPages: 2, items: fullPage('Initial') }));
    loadPoiManagementMock.mockResolvedValueOnce(response({
      page: 2, totalCount: 0, totalPages: 0, items: [],
    }));

    fireEvent.click(screen.getByRole('button', { name: 'Trang tiếp theo' }));
    expect(await screen.findByText('Trang này không có kết quả')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Trang trước' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Về trang đầu' })).toBeTruthy();
    expect(screen.queryByText('Chưa có địa điểm nào')).toBeNull();
  });

  it.each([
    [400, 'Một số bộ lọc chưa hợp lệ. Vui lòng kiểm tra các trường được đánh dấu.'],
    [401, 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tiếp tục.'],
    [403, 'Cần có tài khoản Quản trị viên hoặc Nhân viên đang hoạt động.'],
  ])('shows the safe non-retryable %i error state instead of an empty catalogue', async (status, message) => {
    loadPoiManagementMock.mockRejectedValueOnce(new PoiManagementApiError(
      status, status === 400 ? 'POI_MANAGEMENT_INVALID_QUERY' : 'POI_MANAGEMENT_ACCESS_REQUIRED',
      status === 400 ? { search: ['Review this filter value.'] } : {},
    ));
    render(<PoiCatalogListView />);

    expect((await screen.findByRole('alert')).textContent).toContain(message);
    expect(screen.queryByText('Chưa có địa điểm nào')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Thử lại' })).toBeNull();
    if (status === 400) {
      expect(screen.getByRole('searchbox', { name: 'Tìm địa điểm tham quan' }).getAttribute('aria-invalid')).toBe('true');
    }
  });

  it('retries an unavailable request with the same submitted filters', async () => {
    await renderSuccess();
    loadPoiManagementMock.mockRejectedValueOnce(new PoiManagementApiError(503, 'POI_MANAGEMENT_UNAVAILABLE'));
    fireEvent.change(screen.getByRole('combobox', { name: 'Trạng thái' }), { target: { value: 'Inactive' } });
    expect((await screen.findByRole('alert')).textContent).toContain('Không thể tải danh sách địa điểm');

    loadPoiManagementMock.mockResolvedValueOnce(response({ items: [response().items[1]], totalCount: 1 }));
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(loadPoiManagementMock).toHaveBeenLastCalledWith(
      { page: 1, pageSize: 20, status: 'Inactive' }, expect.any(AbortSignal),
    ));
    expect(await screen.findByText('Historic Museum')).toBeTruthy();
  });

  it('exposes labelled controls, a live result announcement and no mutation affordance', async () => {
    await renderSuccess();
    expect(screen.getByRole('searchbox', { name: 'Tìm địa điểm tham quan' })).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'Danh mục' })).toBeTruthy();
    expect(screen.getByRole('combobox', { name: 'Trạng thái' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain('Đã tải 2 địa điểm.');
    expect(screen.queryByRole('button', { name: /Remove/i })).toBeNull();
  });

  describe('Administrator Deactivate POI affordance (TM-100 / BR-115 / BR-121)', () => {
    it('shows Deactivate button for Active POI when role is Administrator', async () => {
      loadPoiManagementMock.mockResolvedValueOnce(response());
      render(<PoiCatalogListView role="Administrator" />);
      await screen.findByText('Marble Mountains');

      const rowMarble = screen.getByText('Marble Mountains').closest('tr');
      const rowMuseum = screen.getByText('Historic Museum').closest('tr');
      expect(within(rowMarble!).queryByRole('button', { name: /Ngừng hoạt động/i })).not.toBeNull();
      expect(within(rowMuseum!).queryByRole('button', { name: /Ngừng hoạt động/i })).toBeNull();
    });

    it('does not show Deactivate button when role is Staff or omitted', async () => {
      loadPoiManagementMock.mockResolvedValueOnce(response());
      render(<PoiCatalogListView role="Staff" />);
      await screen.findByText('Marble Mountains');

      expect(screen.queryByRole('button', { name: /Ngừng hoạt động/i })).toBeNull();
    });

    it('clicking Deactivate opens the deactivation dialog', async () => {
      loadPoiManagementMock.mockResolvedValueOnce(response());
      render(<PoiCatalogListView role="Administrator" />);
      await screen.findByText('Marble Mountains');

      const deactivateBtn = screen.getByRole('button', { name: /Ngừng hoạt động/i });
      fireEvent.click(deactivateBtn);

      const dialog = await screen.findByRole('dialog');
      expect(dialog).toBeTruthy();
      expect(within(dialog).getByRole('heading', { name: 'Ngừng hoạt động địa điểm' })).toBeTruthy();
      expect(within(dialog).getByText(/Marble Mountains/)).toBeTruthy();
    });
  });

  describe('UC-52 Edit POI affordance (Staff and Administrator, Active POIs only — P2-TM39-1)', () => {
    it.each(['Staff', 'Administrator'] as const)(
      'shows Edit for the Active POI preserving its exact 64-bit string POI ID, but not for the Inactive POI',
      async (role) => {
        loadPoiManagementMock.mockResolvedValueOnce(response());
        render(<PoiCatalogListView role={role} />);
        await screen.findByText('Marble Mountains');

        expect(screen.getByRole('link', { name: /Chỉnh sửa Marble Mountains/i }).getAttribute('href')).toBe(
          '/admin/catalogue/points-of-interest/9007199254740993/edit',
        );
        expect(screen.queryByRole('link', { name: /Chỉnh sửa Historic Museum/i })).toBeNull();
      },
    );
  });
});
