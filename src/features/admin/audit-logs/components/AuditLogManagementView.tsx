'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { GetAuditLogsParams, PaginatedList, AuditLogSummaryDto } from '../types/auditLogAdmin';
import { getAuditLogs, exportAuditLogs, AuditLogServiceError } from '../services/auditLogAdminService';
import { AuditLogFilterBar } from './AuditLogFilterBar';
import { AuditLogTable } from './AuditLogTable';
import { AuditLogPagination } from './AuditLogPagination';
import { AuditLogDetailDrawer } from './AuditLogDetailDrawer';
import { PageHeader } from '@/components/layout/PageHeader';
import { FeedbackAlert } from '@/components/ui/FeedbackAlert';
import { ROUTES } from '@/lib/routes';

export function AuditLogManagementView() {
  const router = useRouter();
  const [filters, setFilters] = useState<GetAuditLogsParams>({
    pageNumber: 1,
    pageSize: 10,
  });

  const [data, setData] = useState<PaginatedList<AuditLogSummaryDto> | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isForbidden, setIsForbidden] = useState<boolean>(false);
  const [isValidationError, setIsValidationError] = useState<boolean>(false);
  const [reloadVersion, setReloadVersion] = useState<number>(0);
  const [selectedLogId, setSelectedLogId] = useState<number | null>(null);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportNotice, setExportNotice] = useState<{ tone: 'success' | 'error'; message: string } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let isCurrentRequest = true;

    getAuditLogs(filters, controller.signal)
      .then((result) => {
        if (isCurrentRequest) {
          setData(result);
          setIsLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (isCurrentRequest) {
          if (err instanceof DOMException && err.name === 'AbortError') return;

          if (err instanceof AuditLogServiceError && err.statusCode === 401) {
            const returnUrl = encodeURIComponent(ROUTES.admin.auditLogs);
            router.replace(`${ROUTES.admin.login}?returnUrl=${returnUrl}`);
            return;
          } else if (err instanceof AuditLogServiceError && (err.statusCode === 403 || err.errorCode === 'Forbidden')) {
            setIsForbidden(true);
            setError('Access denied. Administrator role required.');
          } else if (err instanceof AuditLogServiceError && err.statusCode === 400) {
            setIsValidationError(true);
            setError('Please check the audit log filters and try again.');
          } else if (err instanceof Error) {
            setError(err.message || 'TripMate is temporarily unable to process your request. Please check your connection and try again.');
          } else {
            setError('TripMate is temporarily unable to process your request. Please check your connection and try again.');
          }
          setIsLoading(false);
        }
      });

    return () => {
      isCurrentRequest = false;
      controller.abort();
    };
  }, [filters, reloadVersion, router]);

  const prepareForRequest = () => {
    setIsLoading(true);
    setError(null);
    setIsForbidden(false);
    setIsValidationError(false);
    setData(null);
  };

  const handleFilterChange = (updatedFilters: Partial<GetAuditLogsParams>) => {
    prepareForRequest();
    setFilters((prev) => ({
      ...prev,
      ...updatedFilters,
      pageNumber: 1,
    }));
  };

  const handleResetFilters = () => {
    prepareForRequest();
    setFilters({
      pageNumber: 1,
      pageSize: 10,
    });
  };

  const handlePageChange = (newPage: number) => {
    prepareForRequest();
    setFilters((prev) => ({
      ...prev,
      pageNumber: newPage,
    }));
  };

  const handlePageSizeChange = (newSize: number) => {
    prepareForRequest();
    setFilters((prev) => ({
      ...prev,
      pageSize: newSize,
      pageNumber: 1,
    }));
  };

  const handleExport = async () => {
    if (isExporting) return;
    setIsExporting(true);
    setExportNotice(null);
    try {
      const { blob, filename } = await exportAuditLogs(filters);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      setExportNotice({ tone: 'success', message: 'Audit log exported successfully.' });
    } catch (err: unknown) {
      if (err instanceof AuditLogServiceError && err.statusCode === 401) {
        router.replace(`${ROUTES.admin.login}?returnUrl=${encodeURIComponent(ROUTES.admin.auditLogs)}`);
        return;
      }
      setExportNotice({
        tone: 'error',
        message: err instanceof Error ? err.message : 'Unable to export audit logs.',
      });
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-5 pb-12 text-[#1C2928]">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader
          eyebrow="Bảo mật và tuân thủ"
          title="Nhật ký kiểm tra"
          description="Theo dõi các sự kiện vận hành, bảo mật và quản trị trong hệ thống."
        />
        {!isForbidden && (
          <button
            type="button"
            disabled={isExporting}
            onClick={handleExport}
            className="rounded-xl bg-[#103B39] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#174B4A] disabled:opacity-50"
          >
            {isExporting ? 'Exporting…' : 'Export Audit Log'}
          </button>
        )}
      </div>

      {exportNotice && (
        <FeedbackAlert tone={exportNotice.tone}>{exportNotice.message}</FeedbackAlert>
      )}

      {/* Error Alert Display */}
      {error && (
        <FeedbackAlert
          tone="error"
          title={isForbidden ? 'Không có quyền truy cập' : isValidationError ? 'Kiểm tra bộ lọc nhật ký' : 'Không tải được nhật ký'}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <span>{error}</span>
            {!isForbidden && !isValidationError && (
              <button
                type="button"
                onClick={() => {
                  prepareForRequest();
                  setReloadVersion((version) => version + 1);
                }}
                className="rounded bg-[#93000a] px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-red-800"
              >
                Thử lại
              </button>
            )}
          </div>
        </FeedbackAlert>
      )}

      {/* Search & Filter Bar */}
      <AuditLogFilterBar
        filters={filters}
        onChange={handleFilterChange}
        onReset={handleResetFilters}
      />

      {/* Audit Log Table */}
      <AuditLogTable
        items={data?.items || []}
        isLoading={isLoading}
        onViewDetail={(log) => setSelectedLogId(log.id)}
      />

      {/* Pagination Bar */}
      {data && (
        <AuditLogPagination
          pageNumber={data.pageNumber}
          pageSize={data.pageSize}
          totalPages={data.totalPages}
          totalCount={data.totalCount}
          hasPreviousPage={data.hasPreviousPage}
          hasNextPage={data.hasNextPage}
          onPageChange={handlePageChange}
          onPageSizeChange={handlePageSizeChange}
        />
      )}

      {/* Detail Drawer Component (UC-69) */}
      <AuditLogDetailDrawer
        logId={selectedLogId}
        isOpen={selectedLogId !== null}
        onClose={() => setSelectedLogId(null)}
      />
    </div>
  );
}
