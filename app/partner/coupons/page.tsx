'use client';

import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useWebSession } from '@/features/auth/session/useWebSession';
import { PartnerWorkspaceLayout } from '@/features/operator/common/components/PartnerWorkspaceLayout';
import { PageContentContainer } from '@/features/operator/common/components/PageContentContainer';
import {
  OperatorCouponListView,
  type CouponFilterTab,
} from '@/features/operator/coupons/components/OperatorCouponListView';
import {
  getOperatorCouponsPage,
  type OperatorCouponPageDto,
} from '@/features/operator/coupons/services/operatorCouponService';
import {
  OPERATOR_COUPON_DEFAULT_PAGE_SIZE,
  type CouponDto,
} from '@/features/operator/coupons/types/couponLifecycle';
import { couponVi } from '@/features/operator/coupons/resources/vi';

const VALID_TABS: CouponFilterTab[] = ['ALL', 'Active', 'Scheduled', 'Inactive', 'Expired'];

const EMPTY_COUPON_PAGE: OperatorCouponPageDto = {
  items: [],
  page: 1,
  pageSize: OPERATOR_COUPON_DEFAULT_PAGE_SIZE,
  totalCount: 0,
  totalPages: 0,
  tabCounts: { ALL: 0, Active: 0, Scheduled: 0, Inactive: 0, Expired: 0 },
  totalRedemptions: 0,
};

function OperatorCouponsContent() {
  const { status, context } = useWebSession();
  const searchParams = useSearchParams();

  const initialStatusParam = searchParams?.get('status') as CouponFilterTab | null;
  const initialStatus: CouponFilterTab =
    initialStatusParam && VALID_TABS.includes(initialStatusParam) ? initialStatusParam : 'ALL';
  const initialPageRaw = parseInt(searchParams?.get('page') || '1', 10);
  const initialPage = Number.isFinite(initialPageRaw) && initialPageRaw > 0 ? initialPageRaw : 1;

  const isAuthorizedOperator =
    status === 'authenticated' &&
      context !== null &&
      context.role === 'TourOperator' &&
      context.status === 'Active' &&
      context.applicationStatus === 'Approved' &&
      !context.applicationUnresolved;
  const actorUserId = isAuthorizedOperator ? context.userId : undefined;

  const [page, setPage] = useState(initialPage);
  const [statusFilter, setStatusFilter] = useState<CouponFilterTab>(initialStatus);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [pageData, setPageData] = useState<OperatorCouponPageDto>(EMPTY_COUPON_PAGE);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    const trimmed = searchInput.trim();
    const timerId = window.setTimeout(() => {
      setDebouncedSearch((prev) => {
        if (prev !== trimmed) {
          setPage(1);
        }
        return trimmed;
      });
    }, 250);
    return () => window.clearTimeout(timerId);
  }, [searchInput]);

  useEffect(() => {
    if (status === 'restoring') return;
    const controller = new AbortController();
    let isMounted = true;
    async function load() {
      setLoading(true);
      setErrorMessage(null);
      try {
        if (!isAuthorizedOperator || actorUserId === undefined) {
          if (isMounted) {
            setPageData(EMPTY_COUPON_PAGE);
            setErrorMessage(couponVi.list.authorizationRequired);
          }
          return;
        }
        const res = await getOperatorCouponsPage({
          currentUserId: actorUserId,
          status: statusFilter,
          search: debouncedSearch,
          page,
          pageSize: OPERATOR_COUPON_DEFAULT_PAGE_SIZE,
          signal: controller.signal,
        });
        if (isMounted) {
          if (res.status === 'SUCCESS' && res.data) {
            setPageData(res.data);
            setHasLoadedOnce(true);
          } else {
            setPageData(EMPTY_COUPON_PAGE);
            setErrorMessage(res.message || couponVi.list.loadError);
          }
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        if (isMounted) setErrorMessage(couponVi.list.loadError);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    void load();
    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [status, actorUserId, isAuthorizedOperator, statusFilter, debouncedSearch, page, retryKey]);

  const isLoading = status === 'restoring' || (loading && !hasLoadedOnce);

  const handleStatusChange = (nextStatus: CouponFilterTab) => {
    setStatusFilter(nextStatus);
    setPage(1);
  };

  const handleCouponUpdated = (updated: CouponDto) => {
    setPageData((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === updated.id ? updated : item)),
    }));
    setRetryKey((key) => key + 1);
  };

  return (
    <PartnerWorkspaceLayout activeTab="coupons">
      <PageContentContainer>
        {!isAuthorizedOperator && status !== 'restoring' ? (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-900">
            {couponVi.list.authorizationRequired}
          </div>
        ) : isLoading ? (
          <div className="rounded-2xl border border-[#DCE2DD] bg-white p-12 text-center text-[#5B6E69] shadow-xs">
            <span className="material-symbols-outlined animate-spin text-[32px] text-[#174B4A]">
              progress_activity
            </span>
            <p className="mt-2 text-xs font-bold">{couponVi.page.loadingList}</p>
          </div>
        ) : errorMessage ? (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-900 shadow-xs">
            <p className="text-sm font-bold">{errorMessage}</p>
            <button
              type="button"
              onClick={() => setRetryKey((key) => key + 1)}
              className="mt-3 rounded-xl border border-rose-300 px-4 py-2 text-xs font-bold hover:bg-rose-100 transition"
            >
              {couponVi.list.retry}
            </button>
          </div>
        ) : (
          <OperatorCouponListView
            coupons={pageData.items}
            currentUserId={actorUserId}
            onCouponUpdated={handleCouponUpdated}
            serverPagination={{
              page: pageData.page,
              pageSize: pageData.pageSize,
              totalCount: pageData.totalCount,
              totalPages: pageData.totalPages,
              status: statusFilter,
              search: searchInput,
              tabCounts: pageData.tabCounts,
              totalRedemptions: pageData.totalRedemptions,
              isLoading: loading,
              onPageChange: setPage,
              onStatusChange: handleStatusChange,
              onSearchChange: setSearchInput,
            }}
          />
        )}
      </PageContentContainer>
    </PartnerWorkspaceLayout>
  );
}

export default function OperatorCouponsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F7F5EF] p-8 text-center text-xs text-[#5B6E69]">
          {couponVi.page.loadingDefault}
        </div>
      }
    >
      <OperatorCouponsContent />
    </Suspense>
  );
}
