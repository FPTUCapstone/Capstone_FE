import type { TourLifecycleStatus } from '../types/tourLifecycle';

/**
 * Returns true if the tour is effectively live/published for visitors.
 * A status=Published tour is always live.
 * A status=Approved tour is live once its publishedAtUtc has passed.
 */
export function isLivePublishedTour(
  status: TourLifecycleStatus | string,
  publishedAtUtc: string | null | undefined,
): boolean {
  if (status === 'Published') return true;
  if (status !== 'Approved') return false;
  return (
    Boolean(publishedAtUtc) &&
    Number.isFinite(Date.parse(publishedAtUtc!)) &&
    Date.parse(publishedAtUtc!) <= Date.now()
  );
}

interface OperatorTourStatusBadgeProps {
  status: TourLifecycleStatus;
  publishedAtUtc?: string | null;
  className?: string;
}

export function OperatorTourStatusBadge({ status, publishedAtUtc, className = '' }: OperatorTourStatusBadgeProps) {
  const isPublic = isLivePublishedTour(status, publishedAtUtc);
  switch (status) {
    case 'Draft':
      return (
        <span
          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700 ${className}`}
        >
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" aria-hidden="true" />
          Bản nháp
        </span>
      );
    case 'Pending':
      return (
        <span
          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 border border-amber-200 ${className}`}
        >
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500 animate-pulse" aria-hidden="true" />
          Chờ duyệt
        </span>
      );
    case 'Approved':
      return (
        <span
          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 border border-emerald-200 ${className}`}
        >
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
          {isPublic ? 'Đã công khai' : 'Đã duyệt (chưa công khai)'}
        </span>
      );
    case 'Published':
      return (
        <span
          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-900 border border-emerald-300 ${className}`}
        >
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-600" aria-hidden="true" />
          Đã công khai
        </span>
      );
    case 'Rejected':
      return (
        <span
          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-800 border border-rose-200 ${className}`}
        >
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-rose-500" aria-hidden="true" />
          Bị từ chối
        </span>
      );
    case 'PendingReview':
      return (
        <span
          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 border border-amber-200 ${className}`}
        >
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500 animate-pulse" aria-hidden="true" />
          Bản nháp chờ duyệt
        </span>
      );
    case 'Inactive':
    default:
      return (
        <span
          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-gray-100 px-2.5 py-0.5 text-[11px] font-bold text-gray-600 ${className}`}
        >
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-gray-400" aria-hidden="true" />
          Ngừng hoạt động
        </span>
      );
  }
}
