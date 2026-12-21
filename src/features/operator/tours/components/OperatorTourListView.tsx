'use client';

import { errorText } from '@/lib/vietnameseText';
import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { isLivePublishedTour, OperatorTourStatusBadge } from './OperatorTourStatusBadge';
import { OPERATOR_TOUR_ROUTES, withTourDemoMode } from '../routes';
import { buildBookingListUrl } from '@/features/operator/bookings/routes';
import { removeOperatorTour } from '../services/operatorTourService';
import {
  type TourLifecycleStatus,
  type TourPackageDto,
} from '../types/tourLifecycle';

export interface OperatorTourServerPaginationProps {
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  filter: string;
  search: string;
  statusCounts: {
    ALL: number;
    Draft: number;
    Pending: number;
    Approved: number;
    Published: number;
    Inactive: number;
    Rejected: number;
  };
  isLoading?: boolean;
  onPageChange: (page: number) => void;
  onFilterChange: (filter: string) => void;
  onSearchChange: (search: string) => void;
  onDeleted?: () => void;
}

interface OperatorTourListViewProps {
  tours: TourPackageDto[];
  isDemo?: boolean;
  serverPagination?: OperatorTourServerPaginationProps;
}

const CLIENT_PAGE_SIZE = 20;

export function OperatorTourListView({
  tours,
  isDemo = false,
  serverPagination,
}: OperatorTourListViewProps) {
  const [localFilter, setLocalFilter] = useState<string>('ALL');
  const [localSearchQuery, setLocalSearchQuery] = useState('');
  const [localPage, setLocalPage] = useState(1);
  const [deletedIds, setDeletedIds] = useState<string[]>([]);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteSuccess, setDeleteSuccess] = useState<string | null>(null);
  const [tourPendingDeletion, setTourPendingDeletion] = useState<TourPackageDto | null>(null);
  const successTimeoutRef = useRef<number | null>(null);

  const items = deletedIds.length === 0 ? tours : tours.filter((item) => !deletedIds.includes(item.id));

  useEffect(() => () => {
    if (successTimeoutRef.current !== null) window.clearTimeout(successTimeoutRef.current);
  }, []);

  const showDeleteSuccess = (tourTitle: string) => {
    if (successTimeoutRef.current !== null) window.clearTimeout(successTimeoutRef.current);
    setDeleteSuccess(`Đã xóa “${tourTitle}”.`);
    successTimeoutRef.current = window.setTimeout(() => {
      setDeleteSuccess(null);
      successTimeoutRef.current = null;
    }, 4000);
  };

  const confirmDelete = async () => {
    if (!tourPendingDeletion) return;
    const tour = tourPendingDeletion;
    setDeletingId(tour.id);
    setDeleteError(null);
    try {
      await removeOperatorTour(tour.id);
      setDeletedIds((current) => (current.includes(tour.id) ? current : [...current, tour.id]));
      setTourPendingDeletion(null);
      showDeleteSuccess(tour.title);
      serverPagination?.onDeleted?.();
    } catch (error) {
      setDeleteError(errorText(error, 'Không thể xóa tour. Vui lòng thử lại.'));
    } finally {
      setDeletingId(null);
    }
  };

  const isServerPaginated = Boolean(serverPagination);
  const filter = serverPagination ? serverPagination.filter : localFilter;
  const searchQuery = serverPagination ? serverPagination.search : localSearchQuery;
  const normalizedQuery = searchQuery.trim().toLowerCase();

  /**
   * DH-01: "Published" tab = isLivePublishedTour (status=Published OR Approved+publishedAtUtc≤now)
   * "Approved" tab = status=Approved AND NOT yet live
   * This keeps tab counts and filtered rows 100% consistent with the badge text.
   */
  const matchesFilter = (t: TourPackageDto): boolean => {
    if (filter === 'ALL') return true;
    if (filter === 'Published') return isLivePublishedTour(t.status, t.publishedAtUtc);
    if (filter === 'Approved') return t.status === 'Approved' && !isLivePublishedTour(t.status, t.publishedAtUtc);
    return t.status === filter;
  };

  const filteredTours = isServerPaginated
    ? items
    : items.filter((t) => {
        if (!matchesFilter(t)) return false;
        if (!normalizedQuery) return true;
        return (
          t.title.toLowerCase().includes(normalizedQuery) ||
          t.tourCode.toLowerCase().includes(normalizedQuery) ||
          t.destination.toLowerCase().includes(normalizedQuery)
        );
      });

  const filterCounts = serverPagination
    ? serverPagination.statusCounts
    : {
        ALL: items.length,
        Draft: items.filter((t) => t.status === 'Draft').length,
        Pending: items.filter((t) => t.status === 'Pending').length,
        Approved: items.filter((t) => t.status === 'Approved' && !isLivePublishedTour(t.status, t.publishedAtUtc)).length,
        Published: items.filter((t) => isLivePublishedTour(t.status, t.publishedAtUtc)).length,
        Inactive: items.filter((t) => t.status === 'Inactive').length,
        Rejected: items.filter((t) => t.status === 'Rejected').length,
      };

  const pageSize = serverPagination ? serverPagination.pageSize : CLIENT_PAGE_SIZE;
  const totalCount = serverPagination ? serverPagination.totalCount : filteredTours.length;
  const totalPages = serverPagination
    ? serverPagination.totalPages
    : totalCount === 0
      ? 0
      : Math.ceil(totalCount / pageSize);
  const currentPage = serverPagination
    ? serverPagination.page
    : totalPages === 0
      ? 1
      : Math.min(localPage, totalPages);

  const visibleTours = isServerPaginated
    ? filteredTours
    : filteredTours.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const startDisplay = totalCount === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endDisplay = Math.min(currentPage * pageSize, totalCount);

  const handleFilterChange = (nextFilter: string) => {
    if (serverPagination) {
      serverPagination.onFilterChange(nextFilter);
    } else {
      setLocalFilter(nextFilter);
      setLocalPage(1);
    }
  };

  const handleSearchChange = (nextSearch: string) => {
    if (serverPagination) {
      serverPagination.onSearchChange(nextSearch);
    } else {
      setLocalSearchQuery(nextSearch);
      setLocalPage(1);
    }
  };

  const handlePageChange = (nextPage: number) => {
    if (nextPage < 1 || nextPage > totalPages) return;
    if (serverPagination) {
      serverPagination.onPageChange(nextPage);
    } else {
      setLocalPage(nextPage);
    }
  };

  return (
    <div className="space-y-6">
      {deleteSuccess && (
        <div role="status" className="fixed right-4 top-4 z-[60] flex max-w-sm items-center gap-2 rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm font-semibold text-emerald-800 shadow-lg">
          <span className="material-symbols-outlined text-[20px] text-emerald-600" aria-hidden="true">check_circle</span>
          {deleteSuccess}
        </div>
      )}
      {/* Top Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-extrabold text-[#1C2928] sm:text-2xl">
            Quản lý gói tour
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Danh sách các gói tour thương mại, lịch trình khởi hành và trạng thái xét duyệt.
          </p>
        </div>

        <Link
          href={withTourDemoMode(OPERATOR_TOUR_ROUTES.create, isDemo)}
          className="flex items-center gap-2 rounded-xl bg-[#174B4A] px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#103B39] transition"
        >
          <span className="material-symbols-outlined text-[18px]">add</span>
          Tạo gói tour mới
        </Link>
      </div>

      {/* Demo Mode Indicator */}
      {isDemo && (
        <div className="flex items-center justify-between rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 shadow-2xs">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-amber-600" aria-hidden="true">
              preview
            </span>
            <span>
              <strong>Bản xem trước DEMO:</strong> Đang hiển thị danh sách gói tour mô phỏng với các trạng thái vòng đời khác nhau.
            </span>
          </div>
          <span className="rounded bg-amber-200 px-2 py-0.5 font-bold uppercase text-[10px] text-amber-800">
            CHỈ DÙNG THỬ
          </span>
        </div>
      )}

      {/* Filter Tabs & Search */}
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          {[
            { key: 'ALL', label: 'Tất cả' },
            { key: 'Draft', label: 'Bản nháp' },
            { key: 'Pending', label: 'Chờ duyệt' },
            { key: 'Approved', label: 'Đã duyệt' },
            { key: 'Published', label: 'Đang mở bán' },
            { key: 'Inactive', label: 'Ngừng hoạt động' },
            { key: 'Rejected', label: 'Bị từ chối' },
          ].map((tab) => {
            const isActive = filter === tab.key;
            const count = filterCounts[tab.key as keyof typeof filterCounts] ?? 0;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleFilterChange(tab.key)}
                className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  isActive
                    ? 'bg-[#174B4A] text-white shadow-xs'
                    : 'bg-white text-slate-600 hover:bg-slate-50 border border-slate-200'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                    isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
        <div className="w-full sm:w-64">
          <input
            type="search"
            aria-label="Tìm kiếm gói tour"
            value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="Tìm theo tên tour, mã, điểm đến..."
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#174B4A] focus:outline-hidden"
          />
        </div>
      </div>

      {/* Tours List Table */}
      <div className={`overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition-opacity ${serverPagination?.isLoading ? 'opacity-65' : ''}`}>
        {visibleTours.length === 0 ? (
          <div className="p-12 text-center text-slate-500">
            <span className="material-symbols-outlined text-[48px] text-slate-300">tour</span>
            <p className="mt-2 text-sm font-bold">Chưa có gói tour nào trong danh mục này</p>
            <p className="mt-1 text-xs text-slate-400">
              Hãy bấm &quot;Tạo gói tour mới&quot; để thiết lập chương trình tour đầu tiên của bạn.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DCE2DD] bg-[#F7F5EF] text-[#5B6E69]">
                <tr>
                  <th className="p-3.5 font-bold">Gói tour</th>
                  <th className="p-3.5 font-bold whitespace-nowrap">Điểm đến</th>
                  <th className="p-3.5 font-bold whitespace-nowrap">Thời lượng</th>
                  <th className="p-3.5 text-right font-bold whitespace-nowrap">Giá người lớn</th>
                  <th className="p-3.5 font-bold whitespace-nowrap">Trạng thái</th>
                  <th className="p-3.5 font-bold text-right whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEEB]">
                {visibleTours.map((t) => {
                  const canEdit =
                    t.status === 'Draft' || t.status === 'Rejected' || t.status === 'Approved' || t.status === 'Published';
                  const canSubmit = t.status === 'Draft' || t.status === 'Rejected';
                  const canDelete = canSubmit;

                  return (
                    <tr key={t.id} className="hover:bg-[#F7F5EF]/60 transition">
                      <td className="p-3.5">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8F0EA] text-[#174B4A] font-bold">
                            <span className="material-symbols-outlined text-[20px]">tour</span>
                          </div>
                          <div>
                            <Link
                              href={withTourDemoMode(OPERATOR_TOUR_ROUTES.edit(t.id), isDemo)}
                              className="font-bold text-[#1C2928] hover:text-[#174B4A] transition"
                            >
                              {t.title}
                            </Link>
                            <p className="font-mono text-[11px] text-[#5B6E69]">
                              {t.tourCode} · v{t.version}
                            </p>
                            {(t.upcomingDepartureCount !== undefined || t.completedDepartureCount !== undefined) && (
                              <p className="mt-0.5 text-[11px] text-slate-500">
                                {t.upcomingDepartureCount ?? 0} đợt sắp mở bán
                                {(t.completedDepartureCount ?? 0) > 0 ? ` · ${t.completedDepartureCount} đã hoàn thành` : ''}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="p-3.5 font-medium text-[#1C2928] whitespace-nowrap">{t.destination}</td>
                      <td className="p-3.5 text-[#5B6E69] whitespace-nowrap">{t.durationDays} ngày</td>
                      <td className="p-3.5 text-right tabular-nums font-mono font-bold text-[#1C2928] whitespace-nowrap">
                        {t.basePrice.toLocaleString('vi-VN')} đ
                      </td>
                      <td className="p-3.5 whitespace-nowrap">
                        <OperatorTourStatusBadge status={t.status as TourLifecycleStatus} publishedAtUtc={t.publishedAtUtc} />
                      </td>
                      <td className="p-3.5 text-right">
                        <div className="flex flex-nowrap items-center justify-end gap-2 whitespace-nowrap">
                          {(t.status === 'Approved' || t.status === 'Published' || t.status === 'Inactive') && (
                            <Link
                              href={buildBookingListUrl({ tourId: t.id, isDemo })}
                              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-bold text-[#174B4A] hover:bg-teal-100 transition"
                            >
                              Khách đăng ký
                            </Link>
                          )}
                          {(t.status === 'Approved' || t.status === 'Published') && (
                            <Link
                              href={withTourDemoMode(`${OPERATOR_TOUR_ROUTES.edit(t.id)}?action=add-departure`, isDemo)}
                              className="inline-flex shrink-0 rounded-lg bg-emerald-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-800 transition"
                            >
                              Mở bán đợt mới
                            </Link>
                          )}
                          {canEdit && (
                            <Link
                              href={withTourDemoMode(OPERATOR_TOUR_ROUTES.edit(t.id), isDemo)}
                              className="inline-flex shrink-0 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50 transition"
                            >
                              Chỉnh sửa
                            </Link>
                          )}
                          {(t.status === 'Pending' || t.status === 'Inactive') && (
                            <Link
                              href={withTourDemoMode(OPERATOR_TOUR_ROUTES.edit(t.id), isDemo)}
                              className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-500 hover:bg-slate-50 transition"
                            >
                              Xem chi tiết
                            </Link>
                          )}
                          {canSubmit && (
                            <Link
                              href={withTourDemoMode(OPERATOR_TOUR_ROUTES.submit(t.id), isDemo)}
                              className="inline-flex shrink-0 rounded-lg bg-[#174B4A] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#103B39] transition shadow-2xs"
                            >
                              Gửi duyệt
                            </Link>
                          )}
                          {canDelete && (
                            <button type="button" disabled={deletingId === t.id} aria-label={`Xóa ${t.title}`} onClick={() => {
                              setDeleteError(null);
                              setTourPendingDeletion(t);
                            }} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-rose-600 hover:bg-rose-50 disabled:opacity-50" title="Xóa tour">
                              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">delete</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {totalPages > 1 && (
          <div className="flex flex-col items-center justify-between gap-3 border-t border-slate-200 bg-[#FAF9F5] px-4 py-3 text-xs sm:flex-row">
            <span className="font-medium text-slate-600">
              Hiển thị {startDisplay}–{endDisplay} / {totalCount} gói tour
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handlePageChange(currentPage - 1)}
                disabled={currentPage <= 1 || Boolean(serverPagination?.isLoading)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 transition"
              >
                Trang trước
              </button>
              <span className="px-2 font-bold text-[#1C2928]">
                Trang {currentPage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => handlePageChange(currentPage + 1)}
                disabled={currentPage >= totalPages || Boolean(serverPagination?.isLoading)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 transition"
              >
                Trang sau
              </button>
            </div>
          </div>
        )}
      </div>
      {deleteError && !tourPendingDeletion && <p role="alert" className="mt-3 text-sm font-medium text-rose-600">{deleteError}</p>}
      {tourPendingDeletion && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/45 p-4" role="presentation">
          <section role="dialog" aria-modal="true" aria-labelledby="delete-tour-title" aria-describedby="delete-tour-description" className="w-full max-w-md rounded-2xl border-t-4 border-rose-500 bg-white p-6 shadow-2xl">
            <div>
              <h2 id="delete-tour-title" className="text-lg font-extrabold text-slate-900">Xóa gói tour?</h2>
              <p id="delete-tour-description" className="mt-2 text-sm leading-6 text-slate-600">
                Bạn sắp xóa <strong className="font-bold text-slate-900">{tourPendingDeletion.title}</strong>. Dữ liệu bản nháp và lịch khởi hành của tour này sẽ bị xóa vĩnh viễn.
              </p>
            </div>
            <div className="mt-6 border-t border-slate-100 pt-5">
              {deleteError && (
                <p role="alert" className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">
                  {deleteError}
                </p>
              )}
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-center">
                <button type="button" onClick={() => setTourPendingDeletion(null)} disabled={deletingId !== null} className="rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Hủy</button>
                <button type="button" onClick={() => void confirmDelete()} disabled={deletingId !== null} className="inline-flex items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-50">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">delete</span>
                  {deletingId ? 'Đang xóa…' : 'Xóa tour'}
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
