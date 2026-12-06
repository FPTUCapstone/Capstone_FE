'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { ROUTES } from '@/lib/routes';
import { DeactivatePoiDialog } from './DeactivatePoiDialog';
import { poiManagementEn } from '../resources/en';
import { loadPoiManagement, PoiManagementApiError } from '../services/poi-management-api';
import type {
  PoiManagementCategory,
  PoiManagementItem,
  PoiManagementOpeningHour,
  PoiManagementQuery,
  PoiManagementResponse,
  PoiManagementStatus,
} from '../types/poi-management';

const PAGE_SIZE = 20;
const DAY_NAMES = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

type ViewState =
  | { kind: 'loading' }
  | { kind: 'success'; response: PoiManagementResponse }
  | { kind: 'error'; error: PoiManagementApiError };

function openingHoursSummary(hours: PoiManagementOpeningHour[]) {
  if (hours.length === 0) return poiManagementEn.hoursMissing;
  return hours.map((hour) => {
    const day = DAY_NAMES[hour.dayOfWeek];
    return hour.isClosed
      ? `${day}: Đóng cửa`
      : `${day}: ${hour.openTime}–${hour.closeTime}`;
  }).join('; ');
}

function errorMessage(error: PoiManagementApiError) {
  if (error.status === 400) return poiManagementEn.invalidQuery;
  if (error.status === 401) return poiManagementEn.signedOut;
  if (error.status === 403) return poiManagementEn.accessRequired;
  return poiManagementEn.unavailable;
}

function isBeyondPage(response: PoiManagementResponse) {
  return response.page > Math.max(1, response.totalPages);
}

interface PoiCatalogListViewProps {
  role?: string;
}

export function PoiCatalogListView({ role = 'Administrator' }: PoiCatalogListViewProps = {}) {
  const [draftSearch, setDraftSearch] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState<PoiManagementQuery>({ page: 1, pageSize: PAGE_SIZE });
  const [categories, setCategories] = useState<PoiManagementCategory[]>([]);
  const [state, setState] = useState<ViewState>({ kind: 'loading' });
  const [retryVersion, setRetryVersion] = useState(0);
  const [selectedPoiForDeactivation, setSelectedPoiForDeactivation] = useState<PoiManagementItem | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const requestSequence = useRef(0);

  useEffect(() => {
    if (toastMessage) {
      const timer = setTimeout(() => setToastMessage(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [toastMessage]);

  useEffect(() => {
    const sequence = ++requestSequence.current;
    const controller = new AbortController();
    loadPoiManagement(submittedQuery, controller.signal)
      .then((response) => {
        if (controller.signal.aborted || sequence !== requestSequence.current) return;
        setCategories(response.metadata.categories);
        setState({ kind: 'success', response });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || sequence !== requestSequence.current) return;
        setState({
          kind: 'error',
          error: error instanceof PoiManagementApiError
            ? error
            : new PoiManagementApiError(503, 'POI_MANAGEMENT_UNAVAILABLE'),
        });
      });
    return () => controller.abort();
  }, [submittedQuery, retryVersion]);

  const hasFilters = Boolean(submittedQuery.search || submittedQuery.categoryId || submittedQuery.status);
  const response = state.kind === 'success' ? state.response : null;
  const validationErrors = state.kind === 'error' && state.error.status === 400
    ? state.error.errors
    : {};

  const submitQuery = (update: (current: PoiManagementQuery) => PoiManagementQuery) => {
    requestSequence.current += 1;
    setState({ kind: 'loading' });
    setSubmittedQuery(update);
  };

  const submitSearch = () => {
    const search = draftSearch.trim();
    submitQuery((current) => ({
      ...current,
      page: 1,
      search: search || undefined,
    }));
  };

  const resetFilters = () => {
    setDraftSearch('');
    submitQuery(() => ({ page: 1, pageSize: PAGE_SIZE }));
  };

  return (
    <div className="pb-16 text-[#1C2928]">
      <div className="mx-auto max-w-7xl">
        <PageHeader
          className="mb-6"
          eyebrow={
            <>
              <span aria-hidden="true" className="material-symbols-outlined text-[14px]">location_on</span>
              <span>Quản lý dữ liệu danh mục</span>
            </>
          }
          title="Danh mục địa điểm tham quan"
          description="Màn hình #16: Quản lý điểm tham quan, tọa độ địa lý và lịch hoạt động phục vụ bộ máy đề xuất lộ trình TripMate."
          actions={
            role === 'Staff' ? (
              <Link
                href={ROUTES.admin.createPoi}
                className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-[#103B39] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#174B4A] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A]"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[16px]">add_location_alt</span>
                <span>Tạo địa điểm mới</span>
              </Link>
            ) : undefined
          }
        />

        {/* Filters and Search Bar */}
        <div className="mb-6 flex flex-col gap-4 rounded-2xl border border-[#DCE2DD] bg-[#FFFFFF] p-4 shadow-xs lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
            <div>
              <label htmlFor="poi-category-filter" className="mb-1 block text-xs font-bold text-[#5B6E69]">
                Danh mục
              </label>
              <select
                id="poi-category-filter"
                aria-invalid={Boolean(validationErrors.categoryId)}
                value={submittedQuery.categoryId ?? ''}
                onChange={(event) => submitQuery((current) => ({
                  ...current,
                  page: 1,
                  categoryId: event.target.value ? Number(event.target.value) : undefined,
                }))}
                className="min-h-11 rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] px-3 py-2 text-xs font-semibold text-[#1C2928] focus:border-[#174B4A] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A]/30"
              >
                <option value="">Tất cả</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="poi-status-filter" className="mb-1 block text-xs font-bold text-[#5B6E69]">
                Trạng thái
              </label>
              <select
                id="poi-status-filter"
                aria-invalid={Boolean(validationErrors.status)}
                value={submittedQuery.status ?? ''}
                onChange={(event) => submitQuery((current) => ({
                  ...current,
                  page: 1,
                  status: (event.target.value || undefined) as PoiManagementStatus | undefined,
                }))}
                className="min-h-11 rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] px-3 py-2 text-xs font-semibold text-[#1C2928] focus:border-[#174B4A] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A]/30"
              >
                <option value="">Tất cả</option>
                <option value="Active">Đang hoạt động</option>
                <option value="Inactive">Ngừng hoạt động</option>
              </select>
            </div>

            <button
              type="button"
              onClick={resetFilters}
              className="min-h-11 rounded-xl border border-[#DCE2DD] bg-white px-4 py-2 text-xs font-bold text-[#1C2928] transition hover:bg-[#F7F5EF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A]/30"
            >
              Xóa bộ lọc
            </button>
          </div>

          <form
            className="w-full lg:max-w-md"
            onSubmit={(event) => {
              event.preventDefault();
              submitSearch();
            }}
          >
            <label htmlFor="poi-search" className="mb-1 block text-xs font-bold text-[#5B6E69]">
              Tìm địa điểm tham quan
            </label>
            <div className="flex gap-2">
              <div className="relative min-w-0 flex-1">
                <span aria-hidden="true" className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-[#5B6E69]">
                  search
                </span>
                <input
                  id="poi-search"
                  type="search"
                  value={draftSearch}
                  onChange={(event) => setDraftSearch(event.target.value)}
                  placeholder="Tìm theo tên hoặc địa chỉ…"
                  aria-invalid={Boolean(validationErrors.search)}
                  className="min-h-11 w-full rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] py-2 pl-9 pr-3 text-xs text-[#1C2928] placeholder-[#5B6E69] transition focus:border-[#174B4A] focus:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A]/30"
                />
              </div>
              <button
                type="submit"
                aria-busy={state.kind === 'loading'}
                className="min-h-11 rounded-xl bg-[#174B4A] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#103B39] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A]/40 focus-visible:ring-offset-2"
              >
                Tìm kiếm
              </button>
            </div>
          </form>
        </div>

        <p role="status" aria-live="polite" className="sr-only">
          {state.kind === 'loading'
            ? poiManagementEn.loading
            : state.kind === 'success'
              ? poiManagementEn.loaded(state.response.totalCount)
              : ''}
        </p>

        {/* POI Data Table */}
        <div className="overflow-hidden rounded-2xl border border-[#DCE2DD] bg-[#FFFFFF] shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-xs" aria-label="Bảng dữ liệu địa điểm tham quan" aria-busy={state.kind === 'loading'}>
              <thead className="border-b border-[#DCE2DD] bg-[#F7F5EF] text-[11px] font-bold uppercase tracking-wider text-[#5B6E69]">
                <tr>
                  <th scope="col" className="px-3.5 py-3 whitespace-nowrap">ID</th>
                  <th scope="col" className="px-3.5 py-3">Địa điểm tham quan</th>
                  <th scope="col" className="px-3.5 py-3 whitespace-nowrap">Danh mục</th>
                  <th scope="col" className="px-3.5 py-3 whitespace-nowrap">Tọa độ địa lý</th>
                  <th scope="col" className="px-3.5 py-3">Lịch hoạt động</th>
                  <th scope="col" className="px-3.5 py-3 whitespace-nowrap">Trạng thái</th>
                  <th scope="col" className="px-3.5 py-3 text-right whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE2DD]">
                {state.kind === 'loading' ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-16 text-center text-[#5B6E69]">
                      <span aria-hidden="true" className="material-symbols-outlined animate-spin text-3xl">progress_activity</span>
                      <p className="mt-3 text-sm font-bold text-[#1C2928]">{poiManagementEn.loading}</p>
                    </td>
                  </tr>
                ) : state.kind === 'error' ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-16 text-center text-[#5B6E69]">
                      <div role="alert" className="mx-auto flex max-w-md flex-col items-center">
                        <span aria-hidden="true" className="material-symbols-outlined text-4xl text-error">error</span>
                        <p className="mt-3 text-sm font-bold text-[#1C2928]">{errorMessage(state.error)}</p>
                        {state.error.status === 400 && Object.keys(state.error.errors).length > 0 ? (
                          <p className="mt-1 text-xs text-[#5B6E69]">
                            {Object.values(state.error.errors).flat().join(' ')}
                          </p>
                        ) : null}
                        {state.error.status >= 500 ? (
                          <button
                            type="button"
                            onClick={() => {
                              setState({ kind: 'loading' });
                              setRetryVersion((version) => version + 1);
                            }}
                            className="mt-4 min-h-11 rounded-xl bg-[#174B4A] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#103B39] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A]/40 focus-visible:ring-offset-2"
                          >
                            Thử lại
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ) : state.response.items.length > 0 ? (
                  state.response.items.map((poi: PoiManagementItem) => {
                    const hoursText = openingHoursSummary(poi.openingHours);
                    return (
                    <tr key={poi.id} className="transition-colors hover:bg-[#F7F5EF]/70">
                      <td className="px-3.5 py-3.5 font-mono font-bold text-[#1C2928] whitespace-nowrap">
                        #{poi.id}
                      </td>
                      <td className="px-3.5 py-3.5 max-w-[240px]">
                        <div className="font-bold text-[#1C2928] truncate" title={poi.name}>{poi.name}</div>
                        <div className="truncate text-[11px] text-[#5B6E69]" title={poi.address ?? poiManagementEn.addressMissing}>
                          {poi.address ?? poiManagementEn.addressMissing}
                        </div>
                      </td>
                      <td className="px-3.5 py-3.5 whitespace-nowrap">
                        <span className="inline-flex rounded-full bg-[#E8F0EA] px-2.5 py-0.5 text-[11px] font-semibold text-[#1C2928]">
                          {poi.categoryName}
                        </span>
                      </td>
                      <td className="px-3.5 py-3.5 font-mono text-[11px] text-[#5B6E69] whitespace-nowrap">
                        {poi.latitude.toFixed(4)}, {poi.longitude.toFixed(4)}
                      </td>
                      <td className="px-3.5 py-3.5 text-[#5B6E69]">
                        <div className="line-clamp-2 max-w-[220px] leading-relaxed" title={hoursText}>
                          {hoursText}
                        </div>
                      </td>
                      <td className="px-3.5 py-3.5 whitespace-nowrap">
                        {poi.status === 'Active' ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#BCE0CD] bg-[#E7F2EC] px-2.5 py-0.5 text-[11px] font-semibold text-[#1B5E3C]">
                            <span aria-hidden="true" className="material-symbols-outlined text-[12px]">check_circle</span>
                            <span>Đang hoạt động</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#DCE2DD] bg-[#F7F5EF] px-2.5 py-0.5 text-[11px] font-semibold text-[#5B6E69]">
                            <span aria-hidden="true" className="material-symbols-outlined text-[12px]">block</span>
                            <span>Ngừng hoạt động</span>
                          </span>
                        )}
                      </td>
                      <td className="px-3.5 py-3.5 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-2">
                          {(role === 'Staff' || role === 'Administrator') && poi.status === 'Active' && (
                            <Link
                              href={ROUTES.admin.editPoi(poi.id)}
                              aria-label={`Chỉnh sửa ${poi.name}`}
                              className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[#D0DFD6] bg-[#E8F0EA] px-2.5 py-1.5 text-xs font-semibold text-[#103B39] transition hover:bg-[#D8E7DC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A]/30"
                            >
                              <span aria-hidden="true" className="material-symbols-outlined text-[14px]">edit</span>
                              <span>Chỉnh sửa</span>
                            </Link>
                          )}
                          <Link
                            href={`/pois/${poi.id}`}
                            target="_blank"
                            aria-label={`Xem trước ${poi.name}`}
                            className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[#DCE2DD] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1C2928] transition hover:bg-[#F7F5EF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A]/30"
                          >
                            <span>Xem trước</span>
                            <span aria-hidden="true" className="material-symbols-outlined text-[14px]">open_in_new</span>
                          </Link>
                          {role === 'Administrator' && poi.status === 'Active' && (
                            <button
                              type="button"
                              onClick={() => setSelectedPoiForDeactivation(poi)}
                              aria-label={`Ngừng hoạt động ${poi.name}`}
                              className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-red-200 bg-red-50/70 px-2.5 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500/30"
                            >
                              <span aria-hidden="true" className="material-symbols-outlined text-[14px]">block</span>
                              <span>Ngừng hoạt động</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={7} className="px-5 py-16 text-center text-[#5B6E69]">
                      <div className="mx-auto flex max-w-sm flex-col items-center">
                        <span aria-hidden="true" className="material-symbols-outlined text-4xl text-[#5B6E69]">inventory_2</span>
                        <p className="mt-3 text-sm font-bold text-[#1C2928]">
                          {isBeyondPage(state.response)
                            ? poiManagementEn.beyondPageTitle
                            : hasFilters
                              ? poiManagementEn.noResultsTitle
                              : poiManagementEn.catalogueEmptyTitle}
                        </p>
                        <p className="mt-1 text-xs text-[#5B6E69]">
                          {isBeyondPage(state.response)
                            ? poiManagementEn.beyondPageDetail
                            : hasFilters
                              ? poiManagementEn.noResultsDetail
                              : poiManagementEn.catalogueEmptyDetail}
                        </p>
                        {isBeyondPage(state.response) ? (
                          <div className="mt-4 flex flex-wrap justify-center gap-2">
                            <button
                              type="button"
                              aria-label="Trang trước"
                              onClick={() => submitQuery((current) => ({ ...current, page: Math.max(1, (current.page ?? 1) - 1) }))}
                              className="min-h-11 rounded-xl border border-[#DCE2DD] bg-white px-4 py-2 text-xs font-bold text-[#1C2928] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A]/30"
                            >
                              Trước
                            </button>
                            <button
                              type="button"
                              onClick={() => submitQuery((current) => ({ ...current, page: 1 }))}
                              className="min-h-11 rounded-xl bg-[#174B4A] px-4 py-2 text-xs font-bold text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A]/40 focus-visible:ring-offset-2"
                            >
                              Về trang đầu
                            </button>
                          </div>
                        ) : hasFilters ? (
                          <button
                            type="button"
                            onClick={resetFilters}
                            className="mt-4 min-h-11 rounded-xl border border-[#DCE2DD] bg-white px-4 py-2 text-xs font-bold text-[#1C2928] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A]/30"
                          >
                            Xóa bộ lọc
                          </button>
                        ) : role === 'Staff' ? (
                          <Link
                            href={ROUTES.admin.createPoi}
                            className="mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#174B4A] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#103B39] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A]/40 focus-visible:ring-offset-2"
                          >
                            <span aria-hidden="true" className="material-symbols-outlined text-[16px]">add_location_alt</span>
                            <span>Tạo địa điểm mới</span>
                          </Link>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {response && response.items.length > 0 ? (
          <nav aria-label="Phân trang danh mục địa điểm" className="mt-4 flex flex-col gap-3 rounded-2xl border border-[#DCE2DD] bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs font-semibold text-[#5B6E69]">
              Trang {response.page}/{Math.max(1, response.totalPages)} · Tổng cộng {response.totalCount} địa điểm
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                aria-label="Trang trước"
                disabled={response.page <= 1}
                onClick={() => submitQuery((current) => ({ ...current, page: Math.max(1, (current.page ?? 1) - 1) }))}
                className="min-h-11 rounded-xl border border-[#DCE2DD] bg-white px-4 py-2 text-xs font-bold text-[#1C2928] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A]/30 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Trước
              </button>
              <button
                type="button"
                aria-label="Trang tiếp theo"
                disabled={response.totalPages === 0 || response.page >= response.totalPages}
                onClick={() => submitQuery((current) => ({ ...current, page: (current.page ?? 1) + 1 }))}
                className="min-h-11 rounded-xl bg-[#174B4A] px-4 py-2 text-xs font-bold text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#174B4A]/40 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Tiếp theo
              </button>
            </div>
          </nav>
        ) : null}

        {/* Toast Notification */}
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-xl bg-[#1C2928] px-4 py-3 text-xs font-bold text-white shadow-lg border border-[#103B39] animate-in slide-in-from-bottom"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-green-400 text-base">
              check_circle
            </span>
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Deactivate POI Dialog */}
        <DeactivatePoiDialog
          poi={selectedPoiForDeactivation}
          isOpen={selectedPoiForDeactivation !== null}
          onClose={() => setSelectedPoiForDeactivation(null)}
          onSuccess={(msg) => {
            setToastMessage(msg);
            setSelectedPoiForDeactivation(null);
            setRetryVersion((version) => version + 1);
          }}
        />
      </div>
    </div>
  );
}
