/**
 * BR-135 (owner decision 11/11/2026), the policy every new tour booking is created with:
 * cancelling more than 14 days before departure refunds 100%, 10–14 days 50%, under 10 days 0%.
 * Mirrors Backend `TravelerCancellationPolicy` v3 so the Traveler sees, before paying, what a
 * cancellation would refund for the departure they picked.
 */
export interface RefundTierNotice {
  tone: 'info' | 'warning' | 'danger';
  currentPercent: 100 | 50 | 0;
  lines: string[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The cancellation policy every tour booking is actually created with (BR-135, applied by the
 * Backend regardless of the tour's own policy template). Public pages must show this, not the
 * template, or the Traveler is promised a refund the system will not pay.
 */
export const APPLIED_CANCELLATION_POLICY_LINES: readonly string[] = [
  'Hủy trước ngày khởi hành hơn 14 ngày: hoàn 100% số tiền đã trả.',
  'Hủy trước 10–14 ngày: hoàn 50% số tiền đã trả.',
  'Hủy dưới 10 ngày trước ngày khởi hành: không hoàn tiền.',
  'Tour đã khởi hành thì không thể hủy; sự cố trong chuyến đi được xử lý qua khiếu nại sau chuyến.',
  'Nếu nhà điều hành hủy chuyến, bạn được hoàn 100%.',
];

export const APPLIED_CANCELLATION_SUMMARY = 'Hoàn 100% nếu hủy trước 14 ngày';

function formatVietnam(date: Date): string {
  return new Intl.DateTimeFormat('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(date);
}

export function buildRefundTierNotice(departureUtc: string, now: Date = new Date()): RefundTierNotice | null {
  const departure = new Date(departureUtc);
  if (Number.isNaN(departure.getTime())) return null;
  const remaining = departure.getTime() - now.getTime();
  const fullUntil = new Date(departure.getTime() - 14 * DAY_MS);
  const halfUntil = new Date(departure.getTime() - 10 * DAY_MS);

  if (remaining > 14 * DAY_MS) {
    return {
      tone: 'info',
      currentPercent: 100,
      lines: [
        `Hủy trước ${formatVietnam(fullUntil)}: hoàn 100% số tiền đã trả.`,
        `Hủy từ ${formatVietnam(fullUntil)} đến trước ${formatVietnam(halfUntil)}: hoàn 50%.`,
        `Hủy từ ${formatVietnam(halfUntil)} trở đi: không hoàn tiền.`,
      ],
    };
  }

  if (remaining >= 10 * DAY_MS) {
    return {
      tone: 'warning',
      currentPercent: 50,
      lines: [
        'Ngày khởi hành còn 10–14 ngày: nếu hủy, bạn chỉ được hoàn 50% số tiền đã trả.',
        `Từ ${formatVietnam(halfUntil)} trở đi: không hoàn tiền.`,
      ],
    };
  }

  return {
    tone: 'danger',
    currentPercent: 0,
    lines: [
      'Ngày khởi hành còn dưới 10 ngày: nếu hủy sau khi thanh toán, bạn sẽ không được hoàn tiền.',
      'Hãy chắc chắn về lịch trình của cả đoàn trước khi thanh toán. Bạn vẫn có thể sửa tên hoặc giấy tờ hành khách đến 24 giờ trước giờ khởi hành.',
    ],
  };
}
