import { errorText } from '@/lib/vietnameseText';
import React, { useState } from 'react';
import type { WeatherSafetyReview } from '../types';

interface AcknowledgeReviewFormProps {
  review: WeatherSafetyReview;
  onAcknowledge: (immediateInstructions: string | null) => Promise<void>;
  className?: string;
}

export function AcknowledgeReviewForm({
  review,
  onAcknowledge,
  className = '',
}: AcknowledgeReviewFormProps) {
  const [instructions, setInstructions] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isClosed = review.status === 'Closed';
  const isAcknowledged = review.status === 'Acknowledged';
  const acknowledgedAt = review.acknowledgedAtUtc
    ? `${new Date(review.acknowledgedAtUtc).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })} (giờ Việt Nam)`
    : null;

  if (isAcknowledged || isClosed) {
    return (
      <section className={`rounded-2xl border border-[#DCE2DD] bg-white p-5 shadow-xs space-y-3 ${className}`}>
        <div className="flex items-center gap-2.5 text-sm font-extrabold text-[#1C2928]">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#E8F0EA] text-[#174B4A]">
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              flag
            </span>
          </span>
          <h3>3. Xác nhận tiếp nhận cảnh báo</h3>
        </div>

        <div className="rounded-xl border border-[#B6E7D3] bg-[#E5F6EF]/60 p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#0E7A56]">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              check_circle
            </span>
            <span>{isClosed ? 'Hồ sơ đã đóng' : `Đã xác nhận lúc: ${acknowledgedAt ?? 'N/A'}`}</span>
          </div>

          {isClosed && acknowledgedAt && (
            <p className="text-xs text-[#5B6E69]">Đã xác nhận lúc: {acknowledgedAt}</p>
          )}

          {/* Before an acknowledgement this field only holds the system's evaluation text. */}
          {acknowledgedAt && review.immediateInstructions && (
            <div className="rounded-xl border border-[#DCE2DD] bg-white p-3 text-xs text-[#1C2928]">
              <span className="mb-1 block font-semibold text-[#5B6E69]">
                Ghi chú xác nhận nội bộ
              </span>
              <p className="whitespace-pre-wrap">{review.immediateInstructions}</p>
            </div>
          )}

          {!isClosed && (
            <p className="text-xs text-[#5B6E69]">
              Xác nhận này chỉ ghi nhận bạn đã tiếp nhận thông tin cảnh báo. Trạng thái tour và các
              đơn đặt chỗ giữ nguyên trừ khi bạn chủ động thao tác hủy/dừng.
            </p>
          )}
        </div>
      </section>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    setError(null);
    try {
      const payload = instructions.trim().length > 0 ? instructions.trim() : null;
      await onAcknowledge(payload);
    } catch (err: unknown) {
      const msg = errorText(err, 'Lỗi khi gửi xác nhận');
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={`space-y-4 rounded-2xl border border-[#DCE2DD] bg-white p-5 shadow-xs ${className}`}
    >
      <div className="border-b border-[#ECEFE9] pb-3">
        <h3 className="flex items-center gap-2.5 text-sm font-extrabold text-[#1C2928]">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#E8F0EA] text-[#174B4A]">
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              assignment_turned_in
            </span>
          </span>
          <span>3. Xác nhận tiếp nhận cảnh báo</span>
        </h3>
        <p className="mt-1.5 text-xs text-[#5B6E69]">
          Xác nhận đã đọc để hoàn thành nghĩa vụ kiểm tra an toàn đúng hạn. Hệ thống tuyệt đối{' '}
          <strong className="text-[#1C2928]">không tự động hủy hay dừng tour</strong>; bạn hoàn toàn chủ động quyết định.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-[#F5B5C0] bg-[#FDECEF] p-3 text-xs font-semibold text-[#9F1239]">
          {error}
        </div>
      )}

      <div>
        <label
          htmlFor="immediate-instructions"
          className="mb-1.5 block text-xs font-bold text-[#1C2928]"
        >
          Ghi chú xác nhận nội bộ
        </label>
        <p id="immediate-instructions-help" className="mb-1.5 text-[11px] text-[#5B6E69]">
          Ghi chú này chỉ lưu cho đơn vị tổ chức tour, không gửi cho du khách. Chỉ dẫn an toàn cho du khách được nhập khi hủy hoặc dừng tour.
        </p>
        <textarea
          id="immediate-instructions"
          rows={3}
          maxLength={1000}
          aria-describedby="immediate-instructions-help"
          value={instructions}
          onChange={(e) => setInstructions(e.target.value)}
          disabled={submitting}
          placeholder="Ghi chú cho đội của bạn (không bắt buộc)"
          className="w-full rounded-xl border border-[#DCE2DD] bg-[#FAF9F5] p-2.5 text-xs text-[#1C2928] placeholder:text-[#7A8B86] focus:border-[#174B4A] focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#174B4A]/20 disabled:cursor-not-allowed disabled:bg-[#F1F3F2]"
        />
        <div className="mt-1 flex justify-end text-[11px] text-[#5B6E69]">
          <span>{instructions.length} / 1000 ký tự</span>
        </div>
      </div>

      <div className="flex flex-col items-center justify-between gap-3 border-t border-[#ECEFE9] pt-3 sm:flex-row">
        <span className="text-[11px] text-[#5B6E69]">
          Sau khi xác nhận, bạn vẫn có thể mở phần xem trước tác động để quyết định hủy hoặc dừng tour nếu cần.
        </span>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-[#174B4A] px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#103B39] focus:outline-hidden focus:ring-2 focus:ring-[#103B39] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
        >
          {submitting ? (
            <>
              <span className="material-symbols-outlined animate-spin text-[16px]" aria-hidden="true">
                progress_activity
              </span>
              <span>Đang gửi xác nhận...</span>
            </>
          ) : (
            <>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                done_all
              </span>
              <span>Đã xem cảnh báo</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
}
