/**
 * Service Provider Commission Statement API Client (UC-82, §3.6.6)
 */

import type {
  StatementItem,
  StatementFilterParams,
  ProviderStatementSummary,
  ReportPaymentPayload,
  StatementStatus,
} from '../types';
import { DEMO_STATEMENTS } from '../fixtures';

let localStatements = [...DEMO_STATEMENTS];

function computeSummaryFromItems(items: StatementItem[]): ProviderStatementSummary {
  let dueTotal = 0;
  let overdueCount = 0;
  let issuedCount = 0;
  let reportedTotal = 0;
  let reportedCount = 0;
  let paidTotal = 0;
  let paidCount = 0;

  for (const s of items) {
    if (s.commissionAmount === 0) continue;
    if (s.status === 'Overdue') {
      dueTotal += s.commissionAmount;
      overdueCount += 1;
    } else if (s.status === 'Issued') {
      dueTotal += s.commissionAmount;
      issuedCount += 1;
    } else if (s.status === 'PaymentReported') {
      reportedTotal += s.commissionAmount;
      reportedCount += 1;
    } else if (s.status === 'Paid') {
      paidTotal += s.commissionAmount;
      paidCount += 1;
    }
  }
  return { dueTotal, overdueCount, issuedCount, reportedTotal, reportedCount, paidTotal, paidCount };
}

function parseServerSummary(raw: unknown): ProviderStatementSummary | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const s = raw as Record<string, unknown>;
  if (
    typeof s.dueTotal === 'number' &&
    typeof s.overdueCount === 'number' &&
    typeof s.issuedCount === 'number' &&
    typeof s.reportedTotal === 'number' &&
    typeof s.reportedCount === 'number' &&
    typeof s.paidTotal === 'number' &&
    typeof s.paidCount === 'number'
  ) {
    return {
      dueTotal: s.dueTotal,
      overdueCount: s.overdueCount,
      issuedCount: s.issuedCount,
      reportedTotal: s.reportedTotal,
      reportedCount: s.reportedCount,
      paidTotal: s.paidTotal,
      paidCount: s.paidCount,
    };
  }
  return undefined;
}

export const ProviderStatementService = {
  resetState(): void {
    localStatements = [...DEMO_STATEMENTS];
  },

  async fetchStatements(
    filters: StatementFilterParams = {}
  ): Promise<{
    items: StatementItem[];
    totalCount: number;
    pageNumber?: number;
    pageSize?: number;
    totalPages?: number;
    summary?: ProviderStatementSummary;
  }> {
    const requestedPage = Math.max(1, filters.page ?? 1);
    const requestedPageSize = Math.min(100, Math.max(1, filters.pageSize ?? 20));

    if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'test') {
      try {
        const query = new URLSearchParams();
        if (filters.status && filters.status !== 'All') query.set('status', filters.status);
        if (filters.period && filters.period !== 'All') query.set('period', filters.period);
        if (filters.keyword && filters.keyword.trim()) query.set('keyword', filters.keyword.trim());
        query.set('pageNumber', String(requestedPage));
        query.set('pageSize', String(requestedPageSize));

        const res = await fetch(`/api/provider/statements?${query}`, { credentials: 'same-origin', cache: 'no-store' });
        if (res.ok) {
          const json = await res.json();
          if (json?.success && json.data) {
            const data = json.data;
            const rawItems = Array.isArray(data.items) ? data.items : [];
            const items: StatementItem[] = rawItems.map((s: Record<string, unknown>) => ({
              id: String(s.statementId ?? s.id),
              statementCode: String(s.statementCode ?? ''),
              providerId: typeof s.providerId === 'number' ? s.providerId : 0,
              providerName: typeof s.providerName === 'string' ? s.providerName : 'Provider',
              period: String(s.period ?? ''),
              periodStartDate: String(s.issueDate ?? ''),
              periodEndDate: String(s.dueDate ?? ''),
              completedCount: typeof s.totalRequests === 'number' ? s.totalRequests : 0,
              totalRevenue: typeof s.totalActualAmount === 'number' ? s.totalActualAmount : 0,
              commissionAmount: typeof s.commissionAmount === 'number' ? s.commissionAmount : 0,
              dueDate: String(s.dueDate ?? ''),
              status: (s.status as StatementStatus) || 'Issued',
              bankReference: typeof s.bankTransferReference === 'string' ? s.bankTransferReference : undefined,
              reportedAt: typeof s.reportedAtUtc === 'string' ? s.reportedAtUtc : undefined,
              confirmedAt: typeof s.confirmedAtUtc === 'string' ? s.confirmedAtUtc : undefined,
            }));
            const totalCount = typeof data.totalCount === 'number' ? data.totalCount : items.length;
            const pageSize = typeof data.pageSize === 'number' && data.pageSize > 0 ? data.pageSize : requestedPageSize;
            const pageNumber = typeof data.pageNumber === 'number' && data.pageNumber > 0 ? data.pageNumber : requestedPage;
            const totalPages = typeof data.totalPages === 'number'
              ? data.totalPages
              : totalCount === 0
                ? 0
                : Math.ceil(totalCount / pageSize);
            return {
              items,
              totalCount,
              pageNumber,
              pageSize,
              totalPages,
              summary: parseServerSummary(data.summary),
            };
          }
        }
      } catch {
        // Fall back to local mock data
      }
    }

    let filtered = [...localStatements];

    if (filters.status && filters.status !== 'All') {
      filtered = filtered.filter((s) => s.status === filters.status);
    }

    if (filters.period && filters.period !== 'All') {
      filtered = filtered.filter((s) => s.period === filters.period);
    }

    if (filters.keyword && filters.keyword.trim()) {
      const term = filters.keyword.trim().toLowerCase();
      filtered = filtered.filter(
        (s) =>
          s.statementCode.toLowerCase().includes(term) ||
          (s.bankReference && s.bankReference.toLowerCase().includes(term))
      );
    }

    const totalCount = filtered.length;
    const totalPages = totalCount === 0 ? 0 : Math.ceil(totalCount / requestedPageSize);
    const start = (requestedPage - 1) * requestedPageSize;

    return {
      items: filtered.slice(start, start + requestedPageSize),
      totalCount,
      pageNumber: requestedPage,
      pageSize: requestedPageSize,
      totalPages,
      summary: computeSummaryFromItems(localStatements),
    };
  },

  async getStatementById(id: string): Promise<StatementItem | null> {
    if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'test') {
      try {
        const res = await fetch(`/api/provider/statements/${encodeURIComponent(id)}`, { credentials: 'same-origin', cache: 'no-store' });
        if (res.ok) {
          const json = await res.json();
          if (json?.success && json.data) {
            const s = json.data;
            const requests = Array.isArray(s.requests) ? s.requests : [];
            const item: StatementItem = {
              id: String(s.statementId ?? s.id),
              statementCode: String(s.statementCode ?? ''),
              providerId: typeof s.providerId === 'number' ? s.providerId : 0,
              providerName: typeof s.providerName === 'string' ? s.providerName : 'Provider',
              period: String(s.period ?? ''),
              periodStartDate: String(s.issueDate ?? ''),
              periodEndDate: String(s.dueDate ?? ''),
              completedCount: typeof s.totalRequests === 'number' ? s.totalRequests : requests.length,
              totalRevenue: typeof s.totalActualAmount === 'number' ? s.totalActualAmount : 0,
              commissionAmount: typeof s.commissionAmount === 'number' ? s.commissionAmount : 0,
              dueDate: String(s.dueDate ?? ''),
              status: (s.status as StatementStatus) || 'Issued',
              bankReference: typeof s.bankTransferReference === 'string' ? s.bankTransferReference : undefined,
              reportedAt: typeof s.reportedAtUtc === 'string' ? s.reportedAtUtc : undefined,
              confirmedAt: typeof s.confirmedAtUtc === 'string' ? s.confirmedAtUtc : undefined,
              breakdown: requests.map((r: Record<string, unknown>) => ({
                id: String(r.bookingId ?? ''),
                bookingCode: `REQ-${r.bookingId}`,
                roomOption: typeof r.serviceOption === 'string' ? r.serviceOption : 'Default',
                guestName: typeof r.travelerSummary === 'string' ? r.travelerSummary : 'Traveler',
                checkoutDate: String(r.date ?? ''),
                actualAmount: typeof r.actualAmount === 'number' ? r.actualAmount : 0,
                commissionAmount: typeof r.commissionAmount === 'number' ? r.commissionAmount : 0,
              })),
            };
            return item;
          }
        }
      } catch {
        // Fall back to local mock data
      }
    }

    const found = localStatements.find(
      (item) => item.id === id || item.statementCode === id
    );
    return found ? { ...found } : null;
  },

  /**
   * Report Bank Wire Payment (UC-82).
   * Note: Status transitions to 'PaymentReported', NOT 'Paid'.
   * Paid status requires Staff verification via Screen W106 (PC-02).
   */
  async reportPayment(
    payload: ReportPaymentPayload
  ): Promise<{
    success: boolean;
    updatedStatus: StatementStatus;
    reportedAt: string;
    error?: string;
  }> {
    if (!payload.bankReference || !payload.bankReference.trim()) {
      return {
        success: false,
        updatedStatus: 'Issued',
        reportedAt: '',
        error: 'Vui lòng nhập mã tham chiếu chuyển khoản.',
      };
    }

    if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'test') {
      try {
        const res = await fetch(`/api/provider/statements/${encodeURIComponent(payload.statementId)}/report-payment`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ bankTransferReference: payload.bankReference.trim() }),
        });
        if (res.ok) {
          const json = await res.json();
          if (json?.success && json.data) {
            return {
              success: true,
              updatedStatus: 'PaymentReported',
              reportedAt: typeof json.data.reportedAtUtc === 'string' ? json.data.reportedAtUtc : new Date().toISOString(),
            };
          }
        }
        // If not ok (mock id, unauthenticated, or backend offline), fall back to local mock state
      } catch {
        // Fall back to local mock data
      }
    }

    const idx = localStatements.findIndex(
      (s) => s.id === payload.statementId || s.statementCode === payload.statementId
    );
    if (idx === -1) {
      return {
        success: false,
        updatedStatus: 'Issued',
        reportedAt: '',
        error: 'Không tìm thấy bảng kê.',
      };
    }

    const current = localStatements[idx];
    const reportedAt = new Date().toISOString();

    const updated: StatementItem = {
      ...current,
      status: 'PaymentReported',
      bankReference: payload.bankReference.trim(),
      reportedAt,
    };

    localStatements[idx] = updated;

    return {
      success: true,
      updatedStatus: 'PaymentReported',
      reportedAt,
    };
  },
};
