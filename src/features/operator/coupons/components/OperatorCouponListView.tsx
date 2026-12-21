'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  OPERATOR_COUPON_DEFAULT_PAGE_SIZE,
  type CouponDto,
  type CouponStatus,
} from '../types/couponLifecycle';
import {
  OPERATOR_COUPON_ROUTES,
  buildCouponListUrl,
} from '../routes';
import {
  activateCoupon,
  deactivateCoupon,
  isCouponExpired,
} from '../services/operatorCouponService';
import { OperatorCouponStatusBadge } from './OperatorCouponStatusBadge';
import { DeactivateCouponDialog } from './DeactivateCouponDialog';
import { couponVi } from '../resources/vi';

export type CouponFilterTab = 'ALL' | CouponStatus;

export interface OperatorCouponServerPaginationProps {
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
  status: CouponFilterTab;
  search: string;
  tabCounts: Record<CouponFilterTab, number>;
  totalRedemptions: number;
  isLoading?: boolean;
  onPageChange: (page: number) => void;
  onStatusChange: (status: CouponFilterTab) => void;
  onSearchChange: (search: string) => void;
}

interface OperatorCouponListViewProps {
  coupons: CouponDto[];
  currentUserId?: number | string;
  onCouponUpdated?: (updated: CouponDto) => void;
  serverPagination?: OperatorCouponServerPaginationProps;
}

type FilterTab = CouponFilterTab;

const VALID_STATUSES: FilterTab[] = ['ALL', 'Active', 'Scheduled', 'Inactive', 'Expired'];

function formatDate(dateStr: string): string {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateStr;
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('vi-VN').format(amount) + ' ₫';
}

function formatDiscountHeadline(coupon: CouponDto): string {
  if (coupon.discountType === 'Percentage') {
    return `Giảm ${coupon.discountValue}%`;
  }
  return `Giảm ${formatCurrency(coupon.discountValue)}`;
}

export function OperatorCouponListView({
  coupons,
  currentUserId,
  onCouponUpdated,
  serverPagination,
}: OperatorCouponListViewProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialStatusParam = searchParams?.get('status') as FilterTab | null;
  const initialStatus: FilterTab =
    initialStatusParam && VALID_STATUSES.includes(initialStatusParam)
      ? initialStatusParam
      : 'ALL';

  const initialPageParam = parseInt(searchParams?.get('page') || '1', 10);
  const initialPage = Number.isFinite(initialPageParam) && initialPageParam > 0 ? initialPageParam : 1;

  const [localActiveTab, setLocalActiveTab] = useState<FilterTab>(initialStatus);
  const [localSearchQuery, setLocalSearchQuery] = useState('');
  const [localCurrentPage, setLocalCurrentPage] = useState<number>(initialPage);

  // Quick lifecycle dialog state
  const [dialogCoupon, setDialogCoupon] = useState<CouponDto | null>(null);
  const [dialogAction, setDialogAction] = useState<'deactivate' | 'activate'>('deactivate');
  const [dialogLoading, setDialogLoading] = useState(false);
  const [actionNotice, setActionNotice] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);
  const [renderNow] = useState(() => Date.now());

  const isServerPaginated = Boolean(serverPagination);
  const activeTab = serverPagination ? serverPagination.status : localActiveTab;
  const searchQuery = serverPagination ? serverPagination.search : localSearchQuery;

  const tabCounts = useMemo(() => {
    if (serverPagination) {
      return serverPagination.tabCounts;
    }
    const counts: Record<FilterTab, number> = {
      ALL: coupons.length,
      Active: 0,
      Scheduled: 0,
      Inactive: 0,
      Expired: 0,
    };
    for (const c of coupons) {
      counts[c.status] = (counts[c.status] || 0) + 1;
    }
    return counts;
  }, [coupons, serverPagination]);

  const filteredCoupons = useMemo(() => {
    if (isServerPaginated) return coupons;
    const query = searchQuery.trim().toLowerCase();
    return coupons.filter((c) => {
      if (activeTab !== 'ALL' && c.status !== activeTab) return false;
      if (query && !`${c.couponCode} ${c.name}`.toLowerCase().includes(query)) return false;
      return true;
    });
  }, [coupons, activeTab, searchQuery, isServerPaginated]);

  const totalItems = serverPagination ? serverPagination.totalCount : filteredCoupons.length;
  const pageSize = serverPagination ? serverPagination.pageSize : OPERATOR_COUPON_DEFAULT_PAGE_SIZE;
  const totalPages = serverPagination
    ? Math.max(1, serverPagination.totalPages)
    : Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = serverPagination
    ? Math.min(Math.max(1, serverPagination.page), totalPages)
    : Math.min(localCurrentPage, totalPages);

  const paginatedCoupons = useMemo(() => {
    if (isServerPaginated) return coupons;
    const startIndex = (safePage - 1) * pageSize;
    return filteredCoupons.slice(startIndex, startIndex + pageSize);
  }, [coupons, filteredCoupons, safePage, pageSize, isServerPaginated]);

  const startIndexDisplay = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIndexDisplay = Math.min(safePage * pageSize, totalItems);

  const updateUrl = (newPage: number, newStatus: FilterTab) => {
    const url = buildCouponListUrl({
      page: newPage,
      status: newStatus,
    });
    router.replace(url, { scroll: false });
  };

  const handleTabChange = (tab: FilterTab) => {
    if (serverPagination) {
      serverPagination.onStatusChange(tab);
    } else {
      setLocalActiveTab(tab);
      setLocalCurrentPage(1);
    }
    updateUrl(1, tab);
  };

  const handleSearchChange = (value: string) => {
    if (serverPagination) {
      serverPagination.onSearchChange(value);
    } else {
      setLocalSearchQuery(value);
      setLocalCurrentPage(1);
    }
  };

  const handlePageChange = (newPage: number) => {
    if (newPage < 1 || newPage > totalPages) return;
    if (serverPagination) {
      serverPagination.onPageChange(newPage);
    } else {
      setLocalCurrentPage(newPage);
    }
    updateUrl(newPage, activeTab);
  };

  const handleConfirmQuickStatus = async () => {
    if (!dialogCoupon) return;
    setDialogLoading(true);
    setActionNotice(null);
    try {
      const fn = dialogAction === 'deactivate' ? deactivateCoupon : activateCoupon;
      const res = await fn(dialogCoupon.id, { currentUserId });
      if (res.status === 'SUCCESS' && res.data) {
        onCouponUpdated?.(res.data);
        setDialogCoupon(null);
        setActionNotice({
          tone: 'success',
          message: res.message || couponVi.update.notices.statusSuccess,
        });
      } else {
        setDialogCoupon(null);
        setActionNotice({
          tone: 'error',
          message: res.message || couponVi.update.notices.genericError,
        });
      }
    } finally {
      setDialogLoading(false);
    }
  };

  const stats = useMemo(() => {
    if (serverPagination) {
      return {
        total: serverPagination.tabCounts.ALL,
        active: serverPagination.tabCounts.Active,
        totalRedemptions: serverPagination.totalRedemptions,
      };
    }
    const total = coupons.length;
    const active = coupons.filter((c) => c.status === 'Active').length;
    const totalRedemptions = coupons.reduce((sum, c) => sum + (c.usageCount || 0), 0);
    return { total, active, totalRedemptions };
  }, [coupons, serverPagination]);

  const currentListUrl = buildCouponListUrl({
    page: safePage,
    status: activeTab,
  });

  const createHref = `${OPERATOR_COUPON_ROUTES.create}?returnUrl=${encodeURIComponent(currentListUrl)}`;

  const filterTabs: { key: FilterTab; label: string }[] = [
    { key: 'ALL', label: couponVi.list.filterTabs.all },
    { key: 'Active', label: couponVi.list.filterTabs.active },
    { key: 'Scheduled', label: couponVi.list.filterTabs.scheduled },
    { key: 'Inactive', label: couponVi.list.filterTabs.inactive },
    { key: 'Expired', label: couponVi.list.filterTabs.expired },
  ];

  const canQuickToggle = currentUserId !== undefined;

  return (
    <div className="space-y-5 pb-24">
      {/* Workspace Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-[#1C2928] sm:text-2xl">
            {couponVi.list.title}
          </h1>
          <p className="mt-1 text-xs text-[#5B6E69]">{couponVi.list.description}</p>
        </div>

        <Link
          href={createHref}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#174B4A] px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:bg-[#103B39] transition"
        >
          <span className="material-symbols-outlined text-[18px]">add</span>
          <span>{couponVi.list.createButton}</span>
        </Link>
      </div>

      {/* Action Notice */}
      {actionNotice && (
        <div
          role="alert"
          className={`rounded-2xl border px-4 py-3 text-xs font-bold ${
            actionNotice.tone === 'success'
              ? 'border-[#B6E7D3] bg-[#E5F6EF] text-[#0E7A56]'
              : 'border-rose-200 bg-rose-50 text-[#C8233F]'
          }`}
        >
          {actionNotice.message}
        </div>
      )}

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#DCE2DD] bg-white p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#5B6E69]">
            {couponVi.list.kpi.total}
          </p>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <p className="text-2xl font-black text-[#1C2928]">{stats.total}</p>
            <p className="text-[11px] text-[#5B6E69]">{couponVi.list.kpi.totalSubtext}</p>
          </div>
        </div>

        <div className="rounded-2xl border border-[#DCE2DD] bg-white p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#5B6E69]">
            {couponVi.list.kpi.active}
          </p>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <p className="text-2xl font-black text-[#0E9F6E]">{stats.active}</p>
            <p className="text-[11px] font-medium text-[#0E7A56]">{couponVi.list.kpi.activeSubtext}</p>
          </div>
        </div>

        <div className="rounded-2xl border border-[#DCE2DD] bg-white p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#5B6E69]">
            {couponVi.list.kpi.occupied}
          </p>
          <div className="mt-1.5 flex items-baseline justify-between gap-2">
            <p className="text-2xl font-black text-[#174B4A]">{stats.totalRedemptions}</p>
            <p className="text-[11px] text-[#5B6E69]">{couponVi.list.kpi.occupiedSubtext}</p>
          </div>
        </div>
      </div>

      {/* Unified Filter + Search + Table Container */}
      <div className="overflow-hidden rounded-2xl border border-[#DCE2DD] bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-[#ECEFE9] p-4 sm:flex-row sm:items-center sm:justify-between">
          <nav
            className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
            aria-label={couponVi.list.filterTabs.ariaLabel}
          >
            {filterTabs.map((tab) => {
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => handleTabChange(tab.key)}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    isActive
                      ? 'bg-[#174B4A] text-white shadow-2xs'
                      : 'bg-[#F7F5EF] text-[#536560] hover:bg-[#E8F0EA] hover:text-[#174B4A]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    aria-hidden="true"
                    className={`text-[11px] font-bold ${isActive ? 'text-white/80' : 'text-[#5B6E69]'}`}
                  >
                    ({tabCounts[tab.key]})
                  </span>
                </button>
              );
            })}
          </nav>

          <div className="relative w-full sm:w-64">
            <span className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-[#5B6E69]">
              search
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder={couponVi.list.searchPlaceholder}
              aria-label={couponVi.list.searchAriaLabel}
              className="w-full rounded-xl border border-[#DCE2DD] bg-[#FAF9F5] py-2 pl-9 pr-3 text-xs text-[#1C2928] placeholder:text-[#7A8B86] focus:border-[#174B4A] focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#174B4A]/20"
            />
          </div>
        </div>

        {/* Coupons List / Table */}
        {filteredCoupons.length === 0 ? (
          <div className="p-12 text-center">
            <span className="material-symbols-outlined text-[48px] text-[#C4CEC8]">
              confirmation_number
            </span>
            <h3 className="mt-2 text-sm font-bold text-[#1C2928]">
              {couponVi.list.empty.title}
            </h3>
            <p className="mt-1 text-xs text-[#5B6E69]">
              {couponVi.list.empty.description}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table View */}
            <div className="hidden lg:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#ECEFE9] bg-[#FAF9F5] text-[11px] font-extrabold uppercase text-[#5B6E69]">
                  <tr>
                    <th scope="col" className="px-5 py-3.5">
                      {couponVi.list.table.codeAndName}
                    </th>
                    <th scope="col" className="px-5 py-3.5 text-right">
                      {couponVi.list.table.discount}
                    </th>
                    <th scope="col" className="px-5 py-3.5">
                      {couponVi.list.table.usageProgress}
                    </th>
                    <th scope="col" className="px-5 py-3.5">
                      {couponVi.list.table.validityPeriod}
                    </th>
                    <th scope="col" className="px-5 py-3.5">
                      {couponVi.list.table.scope}
                    </th>
                    <th scope="col" className="px-5 py-3.5">
                      {couponVi.list.table.status}
                    </th>
                    <th scope="col" className="px-5 py-3.5 text-right">
                      {couponVi.list.table.actions}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEFE9]">
                  {paginatedCoupons.map((coupon) => {
                    const usagePercentage =
                      coupon.usageLimit === null
                        ? 0
                        : Math.min(100, Math.round((coupon.usageCount / coupon.usageLimit) * 100));
                    const editHref = `${OPERATOR_COUPON_ROUTES.edit(coupon.id)}?returnUrl=${encodeURIComponent(currentListUrl)}`;
                    const expired =
                      coupon.status === 'Expired' ||
                      (coupon.validToUtc ? Date.parse(coupon.validToUtc) <= renderNow : isCouponExpired(coupon.validTo));
                    const exhausted = coupon.usageLimit !== null && coupon.usageCount >= coupon.usageLimit;

                    return (
                      <tr key={coupon.id} className="hover:bg-[#FAF9F5]/80 transition">
                        <td className="px-5 py-4">
                          <div className="flex flex-col items-start gap-1">
                            <span className="rounded-md border border-[#174B4A]/20 bg-[#E8F0EA] px-2 py-0.5 font-mono text-xs font-black tracking-wider text-[#174B4A]">
                              {coupon.couponCode}
                            </span>
                            <span className="font-semibold text-[#1C2928] line-clamp-1">
                              {coupon.name}
                            </span>
                          </div>
                        </td>

                        <td className="px-5 py-4 text-right tabular-nums whitespace-nowrap">
                          <p className="font-bold text-[#1C2928]">
                            {formatDiscountHeadline(coupon)}
                          </p>
                          {coupon.discountType === 'Percentage' && coupon.maxDiscountAmount != null && (
                            <p className="mt-0.5 text-[11px] text-[#5B6E69]">
                              {couponVi.list.table.maxDiscountShort.replace(
                                '{amount}',
                                formatCurrency(coupon.maxDiscountAmount)
                              )}
                            </p>
                          )}
                        </td>

                        <td className="px-5 py-4">
                          <div className="w-36">
                            <div className="mb-1 flex justify-between text-[11px] font-semibold">
                              <span className="text-[#1C2928]">
                                {couponVi.list.table.occupiedCount.replace('{count}', String(coupon.usageCount))}
                              </span>
                              <span className="text-[#5B6E69]">
                                {coupon.usageLimit === null
                                  ? couponVi.list.table.unlimited
                                  : couponVi.list.table.usagesLimit.replace('{limit}', String(coupon.usageLimit))}
                              </span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#ECEFE9]">
                              <div
                                className={`h-full rounded-full ${expired ? 'bg-[#7A8B86]' : 'bg-[#174B4A]'}`}
                                style={{
                                  width: `${coupon.usageLimit === null ? 0 : Math.max(usagePercentage, coupon.usageCount > 0 ? 6 : 0)}%`,
                                }}
                              />
                            </div>
                          </div>
                        </td>

                        <td className="px-5 py-4 whitespace-nowrap text-[#536560]">
                          <span>{formatDate(coupon.validFrom)}</span>
                          <span className="mx-1 text-[#9AA8A3]">&ndash;</span>
                          <span>{formatDate(coupon.validTo)}</span>
                        </td>

                        <td className="px-5 py-4 text-[#536560]">
                          {coupon.appliesToAllTours ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1C2928]">
                              <span className="material-symbols-outlined text-[16px] text-[#5B6E69]">
                                public
                              </span>
                              {couponVi.list.table.allTours}
                            </span>
                          ) : (
                            <span className="text-[11px] font-semibold text-[#1C2928]">
                              {couponVi.list.table.toursCount.replace(
                                '{count}',
                                String(coupon.appliedTourIds.length)
                              )}
                            </span>
                          )}
                        </td>

                        <td className="px-5 py-4">
                          <OperatorCouponStatusBadge status={coupon.status} />
                          {coupon.usageLimit !== null && coupon.usageCount >= coupon.usageLimit && (
                            <p className="mt-1 max-w-48 text-[11px] text-amber-800">{couponVi.dialog.exhaustedNotice}</p>
                          )}
                        </td>

                        <td className="px-5 py-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <Link
                              href={editHref}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#DCE2DD] bg-white px-2.5 py-1.5 text-xs font-bold text-[#1C2928] hover:border-[#174B4A] hover:text-[#174B4A] transition"
                            >
                              <span className="material-symbols-outlined text-[16px]">edit</span>
                              <span>{couponVi.list.table.editAction}</span>
                            </Link>
                            {canQuickToggle && !expired && coupon.status !== 'Inactive' && (
                              <button
                                type="button"
                                aria-label={couponVi.list.table.quickDeactivateAria.replace('{code}', coupon.couponCode)}
                                title={couponVi.list.table.quickDeactivateAria.replace('{code}', coupon.couponCode)}
                                onClick={() => {
                                  setDialogAction('deactivate');
                                  setDialogCoupon(coupon);
                                }}
                                className="inline-flex items-center justify-center rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-[#C8233F] hover:bg-rose-100 transition"
                              >
                                <span className="material-symbols-outlined text-[16px]">pause_circle</span>
                              </button>
                            )}
                            {canQuickToggle && !expired && coupon.status === 'Inactive' && (
                              <button
                                type="button"
                                disabled={exhausted}
                                aria-label={couponVi.list.table.quickActivateAria.replace('{code}', coupon.couponCode)}
                                title={
                                  exhausted
                                    ? 'Mã đã dùng hết lượt. Vui lòng bấm Sửa để tăng giới hạn lượt dùng trước khi kích hoạt lại.'
                                    : couponVi.list.table.quickActivateAria.replace('{code}', coupon.couponCode)
                                }
                                onClick={() => {
                                  if (exhausted) return;
                                  setDialogAction('activate');
                                  setDialogCoupon(coupon);
                                }}
                                className="inline-flex items-center justify-center rounded-lg border border-[#B6E7D3] bg-[#E5F6EF] p-1.5 text-[#0E7A56] hover:bg-emerald-100 transition disabled:cursor-not-allowed disabled:opacity-45"
                              >
                                <span className="material-symbols-outlined text-[16px]">play_circle</span>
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

            {/* Mobile / Tablet Cards View */}
            <div className="lg:hidden divide-y divide-[#ECEFE9]">
              {paginatedCoupons.map((coupon) => {
                const usagePercentage =
                  coupon.usageLimit === null
                    ? 0
                    : Math.min(100, Math.round((coupon.usageCount / coupon.usageLimit) * 100));
                const editHref = `${OPERATOR_COUPON_ROUTES.edit(coupon.id)}?returnUrl=${encodeURIComponent(currentListUrl)}`;

                return (
                  <div key={coupon.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="rounded-md border border-[#174B4A]/20 bg-[#E8F0EA] px-2 py-0.5 font-mono text-xs font-black tracking-wider text-[#174B4A]">
                          {coupon.couponCode}
                        </span>
                        <p className="mt-1 text-xs font-bold text-[#1C2928]">{coupon.name}</p>
                      </div>
                      <OperatorCouponStatusBadge status={coupon.status} />
                    </div>

                    <div className="grid grid-cols-2 gap-2 border-t border-[#F0EFEA] pt-2 text-xs">
                      <div>
                        <span className="text-[11px] font-bold text-[#5B6E69]">
                          {couponVi.list.table.discount}
                        </span>
                        <p className="font-bold text-[#174B4A]">{formatDiscountHeadline(coupon)}</p>
                      </div>
                      <div>
                        <span className="text-[11px] font-bold text-[#5B6E69]">
                          {couponVi.list.table.validityPeriod}
                        </span>
                        <p className="font-medium text-[#536560]">
                          {formatDate(coupon.validFrom)} &ndash; {formatDate(coupon.validTo)}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] font-medium text-[#5B6E69]">
                        <span>{couponVi.list.kpi.occupied}</span>
                        <span className="font-semibold text-[#1C2928]">
                          {coupon.usageCount} /{' '}
                          {coupon.usageLimit === null ? couponVi.list.table.unlimited : coupon.usageLimit}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#ECEFE9]">
                        <div
                          className="h-full rounded-full bg-[#174B4A]"
                          style={{ width: `${usagePercentage}%` }}
                        />
                      </div>
                    </div>

                    {coupon.usageLimit !== null && coupon.usageCount >= coupon.usageLimit && (
                      <p className="text-[11px] text-amber-800">{couponVi.dialog.exhaustedNotice}</p>
                    )}
                    <div className="flex items-center justify-between border-t border-[#F0EFEA] pt-2">
                      <span className="text-[11px] text-[#5B6E69]">
                        {coupon.appliesToAllTours
                          ? couponVi.list.table.allTours
                          : couponVi.list.table.toursCount.replace(
                              '{count}',
                              String(coupon.appliedTourIds.length)
                            )}
                      </span>
                      <Link
                        href={editHref}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#DCE2DD] bg-white px-3 py-1.5 text-xs font-bold text-[#1C2928] hover:border-[#174B4A] transition"
                      >
                        <span className="material-symbols-outlined text-[16px]">edit</span>
                        <span>{couponVi.list.table.editAction}</span>
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination Footer */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-[#ECEFE9] bg-[#FAF9F5] px-5 py-3 text-xs">
              <span className="font-medium text-[#536560]">
                {couponVi.list.pagination.showing
                  .replace('{start}', String(startIndexDisplay))
                  .replace('{end}', String(endIndexDisplay))
                  .replace('{total}', String(totalItems))}
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePageChange(safePage - 1)}
                  disabled={safePage <= 1}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#DCE2DD] bg-white px-3 py-1.5 font-bold text-[#1C2928] shadow-2xs hover:bg-[#F7F5EF] disabled:opacity-40 disabled:cursor-not-allowed transition"
                >
                  <span className="material-symbols-outlined text-[16px]">chevron_left</span>
                  <span>{couponVi.list.pagination.previous}</span>
                </button>

                <span className="px-2 font-bold text-[#1C2928]">
                  {couponVi.list.pagination.page
                    .replace('{current}', String(safePage))
                    .replace('{total}', String(totalPages))}
                </span>

                <button
                  type="button"
                  onClick={() => handlePageChange(safePage + 1)}
                  disabled={safePage >= totalPages}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#DCE2DD] bg-white px-3 py-1.5 font-bold text-[#1C2928] shadow-2xs hover:bg-[#F7F5EF] disabled:opacity-40 disabled:cursor-not-allowed transition"
                >
                  <span>{couponVi.list.pagination.next}</span>
                  <span className="material-symbols-outlined text-[16px]">chevron_right</span>
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Quick Lifecycle Confirmation Modal */}
      {dialogCoupon && (
        <DeactivateCouponDialog
          open={Boolean(dialogCoupon)}
          action={dialogAction}
          couponCode={dialogCoupon.couponCode}
          usageCount={dialogCoupon.usageCount}
          usageLimit={dialogCoupon.usageLimit}
          loading={dialogLoading}
          onClose={() => setDialogCoupon(null)}
          onConfirm={handleConfirmQuickStatus}
        />
      )}
    </div>
  );
}
