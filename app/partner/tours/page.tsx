'use client';

import { errorText } from '@/lib/vietnameseText';
import React, { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { PartnerWorkspaceLayout } from '@/features/operator/common/components/PartnerWorkspaceLayout';
import { PageContentContainer } from '@/features/operator/common/components/PageContentContainer';
import { OperatorTourListView } from '@/features/operator/tours/components/OperatorTourListView';
import { isTourDemoAllowedInCurrentEnv } from '@/features/operator/tours/data/operatorTourDemoFixtures';
import {
  getOperatorToursPage,
  OPERATOR_TOUR_DEFAULT_PAGE_SIZE,
  type OperatorTourPageData,
} from '@/features/operator/tours/services/operatorTourService';

const EMPTY_STATUS_COUNTS: OperatorTourPageData['statusCounts'] = {
  ALL: 0,
  Draft: 0,
  Pending: 0,
  Approved: 0,
  Published: 0,
  Inactive: 0,
  Rejected: 0,
};

function OperatorToursWorkspace({
  initialFilter,
  isDemo,
}: {
  initialFilter: 'ALL' | 'no-upcoming';
  isDemo: boolean;
}) {
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState<string>(initialFilter);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [pageData, setPageData] = useState<OperatorTourPageData>({
    items: [],
    page: 1,
    pageSize: OPERATOR_TOUR_DEFAULT_PAGE_SIZE,
    totalCount: 0,
    totalPages: 0,
    statusCounts: EMPTY_STATUS_COUNTS,
  });
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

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
    const controller = new AbortController();
    let isMounted = true;
    async function load() {
      setLoading(true);
      setLoadError(null);
      try {
        const res = await getOperatorToursPage({
          page,
          pageSize: OPERATOR_TOUR_DEFAULT_PAGE_SIZE,
          filter,
          search: debouncedSearch,
          allowDemo: isDemo,
          signal: controller.signal,
        });
        if (isMounted && res.data) {
          setPageData(res.data);
          setHasLoadedOnce(true);
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        if (isMounted) {
          setLoadError(errorText(error, 'Không thể tải danh sách gói tour.'));
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    void load();
    return () => {
      isMounted = false;
      controller.abort();
    };
  }, [isDemo, page, filter, debouncedSearch, reloadKey]);

  const handleFilterChange = (nextFilter: string) => {
    setFilter(nextFilter);
    setPage(1);
  };

  return (
    <PartnerWorkspaceLayout activeTab="tours" isDemo={isDemo}>
      <PageContentContainer>
        {loading && !hasLoadedOnce ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-slate-500 shadow-xs">
            <span className="material-symbols-outlined animate-spin text-[32px] text-[#174B4A]">
              progress_activity
            </span>
            <p className="mt-2 text-xs font-bold">Đang tải danh sách gói tour...</p>
          </div>
        ) : loadError ? (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
            {loadError}
          </div>
        ) : (
          <OperatorTourListView
            tours={pageData.items}
            isDemo={isDemo}
            initialFilter={initialFilter}
            serverPagination={{
              page: pageData.page,
              pageSize: pageData.pageSize,
              totalCount: pageData.totalCount,
              totalPages: pageData.totalPages,
              filter,
              search: searchInput,
              statusCounts: pageData.statusCounts,
              isLoading: loading,
              onPageChange: setPage,
              onFilterChange: handleFilterChange,
              onSearchChange: setSearchInput,
              onDeleted: () => setReloadKey((k) => k + 1),
            }}
          />
        )}
      </PageContentContainer>
    </PartnerWorkspaceLayout>
  );
}

function OperatorToursContent() {
  const searchParams = useSearchParams();
  const initialFilter = searchParams.get('filter') === 'no-upcoming' ? 'no-upcoming' : 'ALL';
  const isDemoParam = searchParams.get('demo') === '1';
  const isDemo = isDemoParam && isTourDemoAllowedInCurrentEnv();

  return (
    <OperatorToursWorkspace
      key={`${initialFilter}-${isDemo ? 'demo' : 'live'}`}
      initialFilter={initialFilter}
      isDemo={isDemo}
    />
  );
}

export default function OperatorToursPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8FAFC] p-8 text-center text-xs text-slate-500">
          Đang tải...
        </div>
      }
    >
      <OperatorToursContent />
    </Suspense>
  );
}
