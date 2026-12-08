import type { AnalyticsStatus } from '@/features/admin/shared/types/analytics';

interface AnalyticsEmptyStateProps {
  status?: AnalyticsStatus;
  categoryName?: string;
}

export function AnalyticsEmptyState({
  status = 'DATA_SOURCE_NOT_CONNECTED',
  categoryName = 'Analytics',
}: AnalyticsEmptyStateProps) {
  if (status === 'LOADING') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex min-h-[360px] flex-col items-center justify-center rounded-2xl border border-[#DCE2DD] bg-[#FFFFFF] p-8 text-center shadow-xs"
      >
        <span className="material-symbols-outlined animate-spin text-4xl text-[#5B6E69]" aria-hidden="true">
          progress_activity
        </span>
        <h3 className="mt-4 text-base font-bold text-[#1C2928]">Đang kết nối dữ liệu...</h3>
        <p className="mt-1 text-xs text-[#5B6E69]">Đang tải chỉ số kinh doanh và báo cáo hoạt động.</p>
      </div>
    );
  }

  if (status === 'ERROR') {
    return (
      <div
        role="alert"
        className="flex min-h-[360px] flex-col items-center justify-center rounded-2xl border border-[#F2D8B3] bg-[#FBF3E8] p-8 text-center shadow-xs"
      >
        <span className="material-symbols-outlined text-4xl text-[#8F5419]" aria-hidden="true">
          error_outline
        </span>
        <span className="mt-3 inline-flex rounded-full border border-[#F2D8B3] bg-[#F7EBE5] px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#8F5419]">
          LỖI
        </span>
        <h3 className="mt-3 text-lg font-bold text-[#1C2928]">Không thể tải dữ liệu phân tích</h3>
        <p className="mt-1 max-w-md text-xs leading-relaxed text-[#5B6E69]">
          Dịch vụ báo cáo gặp lỗi. Vui lòng kiểm tra kết nối backend và thử lại.
        </p>
      </div>
    );
  }

  if (status === 'AUTHORIZATION_BLOCKED') {
    return (
      <div
        role="alert"
        className="flex min-h-[360px] flex-col items-center justify-center rounded-2xl border border-[#DCE2DD] bg-[#FFFFFF] p-8 text-center shadow-xs"
      >
        <span className="material-symbols-outlined text-4xl text-[#5B6E69]" aria-hidden="true">
          lock
        </span>
        <span className="mt-3 inline-flex rounded-full border border-[#DCE2DD] bg-[#F7F5EF] px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#5B6E69]">
          KHÔNG CÓ QUYỀN
        </span>
        <h3 className="mt-3 text-lg font-bold text-[#1C2928]">Truy cập bị hạn chế</h3>
        <p className="mt-1 max-w-md text-xs leading-relaxed text-[#5B6E69]">
          Tài khoản quản trị của bạn không có quyền xem dữ liệu {categoryName}.
        </p>
      </div>
    );
  }

  if (status === 'NO_DATA') {
    return (
      <div
        role="status"
        className="flex min-h-[360px] flex-col items-center justify-center rounded-2xl border border-[#DCE2DD] bg-[#FFFFFF] p-8 text-center shadow-xs"
      >
        <span className="material-symbols-outlined text-4xl text-[#5B6E69]" aria-hidden="true">
          query_stats
        </span>
        <span className="mt-3 inline-flex rounded-full border border-[#DCE2DD] bg-[#F7F5EF] px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#5B6E69]">
          KHÔNG CÓ DỮ LIỆU
        </span>
        <h3 className="mt-3 text-lg font-bold text-[#1C2928]">Không có dữ liệu trong khoảng thời gian này</h3>
        <p className="mt-1 max-w-md text-xs leading-relaxed text-[#5B6E69]">
          Không có sự kiện hoặc giao dịch nào được ghi nhận. Hãy thử chọn khoảng thời gian rộng hơn.
        </p>
      </div>
    );
  }

  // Default: DATA_SOURCE_NOT_CONNECTED
  return (
    <div
      role="status"
      className="flex min-h-[380px] flex-col items-center justify-center rounded-2xl border border-[#DCE2DD] bg-[#FFFFFF] p-8 text-center shadow-xs sm:p-12"
    >
      <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#E8F0EA] text-[#174B4A]">
        <span className="material-symbols-outlined text-4xl" aria-hidden="true">
          hub
        </span>
      </div>

      <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#DCE2DD] bg-[#F7F5EF] px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[#5B6E69]">
        <span className="h-1.5 w-1.5 rounded-full bg-[#5B6E69]" aria-hidden="true" />
        <span>CHƯA KẾT NỐI</span>
      </span>

      <h3 className="mt-3 text-xl font-bold text-[#1C2928]">Chưa có dữ liệu phân tích</h3>

      <p className="mt-2 max-w-md text-sm leading-relaxed text-[#5B6E69]">
        Dữ liệu phân tích sẽ hiển thị khi nguồn dữ liệu được kết nối.
      </p>

      <p className="mt-4 rounded-xl border border-[#DCE2DD] bg-[#F7F5EF] px-4 py-2.5 text-xs text-[#5B6E69]">
        Chỉ số {categoryName} yêu cầu kết nối đến backend báo cáo (UC-67 / Dịch vụ phân tích nền tảng).
      </p>
    </div>
  );
}
