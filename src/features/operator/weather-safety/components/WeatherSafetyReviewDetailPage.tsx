'use client';

import { errorText } from '@/lib/vietnameseText';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import type { WeatherSafetyReview } from '../types';
import {
  getWeatherSafetyReview,
  acknowledgeWeatherSafetyReview,
  WeatherSafetyApiError,
} from '../weatherSafetyApi';
import { WeatherSafetyReviewStatusBadge } from './WeatherSafetyReviewStatusBadge';
import { ReviewDeadline } from './ReviewDeadline';
import { WeatherEventSummary } from './WeatherEventSummary';
import { AcknowledgeReviewForm } from './AcknowledgeReviewForm';
import { useWeatherSafetyRealtime } from '../realtime/useWeatherSafetyRealtime';
import { useWebSession } from '@/features/auth/session/useWebSession';
import { EmergencyImpactPanel } from '@/features/operator/tours/emergency/components/EmergencyImpactPanel';
import { CancelBeforeDepartureForm } from '@/features/operator/tours/emergency/components/CancelBeforeDepartureForm';
import { EmergencyStopForm } from '@/features/operator/tours/emergency/components/EmergencyStopForm';
import { EmergencyEvidenceEditor } from '@/features/operator/tours/emergency/components/EmergencyEvidenceEditor';
import { refundResultMessage } from '@/features/operator/tours/emergency/refundMessages';
import { departureStatusLabel } from '@/features/operator/tours/emergency/departureStatusLabel';
import { formatVietnamDateTime } from '../weatherLabels';
import type {
  EmergencyTourImpactResponse,
  EmergencyTourActionResponse,
} from '@/features/operator/tours/emergency/types';

interface WeatherSafetyReviewDetailPageProps {
  reviewId: number;
  onBack?: () => void;
}

export function WeatherSafetyReviewDetailPage({
  reviewId,
  onBack,
}: WeatherSafetyReviewDetailPageProps) {
  const { status: sessionStatus } = useWebSession();
  const [review, setReview] = useState<WeatherSafetyReview | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [isNotFound, setIsNotFound] = useState<boolean>(false);
  const isFetchingRef = useRef<boolean>(false);

  const [showEmergencyFlow, setShowEmergencyFlow] = useState(false);
  const [selectedImpact, setSelectedImpact] = useState<EmergencyTourImpactResponse | null>(null);
  const [actionSuccessResult, setActionSuccessResult] = useState<EmergencyTourActionResponse | null>(null);

  const loadReview = useCallback(async (isBackground = false) => {
    if (sessionStatus === 'restoring' || isFetchingRef.current) return;
    isFetchingRef.current = true;
    if (!isBackground) {
      setLoading(true);
      setError(null);
      setIsNotFound(false);
    }
    try {
      const data = await getWeatherSafetyReview(reviewId);
      setReview(data);
      setError(null);
      setIsNotFound(false);
    } catch (err: unknown) {
      if (err instanceof WeatherSafetyApiError && (err.status === 404 || err.status === 403)) {
        setIsNotFound(true);
      } else if (!isBackground) {
        const msg = errorText(err, 'Không thể tải chi tiết cảnh báo');
        setError(msg);
      }
    } finally {
      if (!isBackground) {
        setLoading(false);
      }
      isFetchingRef.current = false;
    }
  }, [reviewId, sessionStatus]);

  useWeatherSafetyRealtime({
    onRefreshHint: () => {
      void loadReview(true);
    },
  });

  useEffect(() => {
    if (sessionStatus === 'restoring') return;
    let isMounted = true;
    getWeatherSafetyReview(reviewId)
      .then((data) => {
        if (isMounted) {
          setReview(data);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (isMounted) {
          if (err instanceof WeatherSafetyApiError && (err.status === 404 || err.status === 403)) {
            setIsNotFound(true);
          } else {
            const msg = errorText(err, 'Không thể tải chi tiết cảnh báo');
            setError(msg);
          }
          setLoading(false);
        }
      });
    return () => {
      isMounted = false;
    };
  }, [reviewId, sessionStatus]);

  const handleAcknowledge = async (immediateInstructions: string | null) => {
    await acknowledgeWeatherSafetyReview(reviewId, { immediateInstructions });
    await loadReview();
  };

  const handleActionSuccess = async (result: EmergencyTourActionResponse) => {
    setActionSuccessResult(result);
    setSelectedImpact(null);
    setShowEmergencyFlow(false);
    await loadReview();
  };

  if (loading) {
    return (
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-center gap-3 px-4 py-16 text-[#5B6E69]">
        <span className="material-symbols-outlined animate-spin text-4xl text-[#174B4A]" aria-hidden="true">
          progress_activity
        </span>
        <p className="text-sm font-medium">Đang tải chi tiết cảnh báo thời tiết...</p>
      </div>
    );
  }

  if (isNotFound) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 px-4 py-16 text-center">
        <div className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-white border border-[#DCE2DD] text-[#5B6E69] shadow-xs">
          <span className="material-symbols-outlined text-3xl" aria-hidden="true">
            search_off
          </span>
        </div>
        <h2 className="text-xl font-extrabold text-[#1C2928]">Không tìm thấy hồ sơ cảnh báo</h2>
        <p className="mx-auto max-w-md text-xs text-[#5B6E69]">
          Hồ sơ này không tồn tại hoặc bạn không có quyền truy cập vào thông tin cảnh báo này.
        </p>
        <div>
          <Link
            href="/partner/weather-safety-reviews"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#174B4A] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#103B39]"
          >
            &larr; Trở về danh sách cảnh báo
          </Link>
        </div>
      </div>
    );
  }

  if (error || !review) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 px-4 py-16 text-center">
        <div className="space-y-3 rounded-2xl border border-[#F5B5C0] bg-[#FDECEF] p-6 shadow-xs">
          <p className="text-sm font-bold text-[#9F1239]">
            {error || 'Không thể tải chi tiết cảnh báo thời tiết.'}
          </p>
          <button
            type="button"
            onClick={() => void loadReview()}
            className="inline-flex items-center gap-1 rounded-xl bg-[#C8233F] px-4 py-2 text-xs font-bold text-white transition hover:opacity-95"
          >
            Thử lại
          </button>
        </div>
      </div>
    );
  }

  const canDecide = review.status !== 'Closed';
  const refundResult = actionSuccessResult ? refundResultMessage(actionSuccessResult) : null;
  const hasTerminalSchedule =
    Boolean(actionSuccessResult) ||
    review.scheduleStatus === 'Cancelled' ||
    review.scheduleStatus === 'EmergencyStopped';

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6 pb-20">
      {/* Top Coastal Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="mt-0.5 inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border border-[#DCE2DD] bg-white px-3 text-xs font-bold text-[#1C2928] shadow-xs transition hover:border-[#174B4A] hover:text-[#174B4A]"
            >
              &larr; Danh sách
            </button>
          ) : (
            <Link
              href="/partner/weather-safety-reviews"
              className="mt-0.5 inline-flex h-9 shrink-0 items-center gap-1 rounded-xl border border-[#DCE2DD] bg-white px-3 text-xs font-bold text-[#1C2928] shadow-xs transition hover:border-[#174B4A] hover:text-[#174B4A]"
            >
              &larr; Danh sách
            </Link>
          )}

          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-lg font-extrabold tracking-tight text-[#1C2928] sm:text-xl">
                <span>Hồ sơ #{review.id}</span>
                <span className="text-[#5B6E69] font-normal"> (Lịch #{review.tourScheduleId}) &middot; </span>
                <span>{review.tourTitle}</span>
              </h1>
              <WeatherSafetyReviewStatusBadge status={review.status} />
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5B6E69]">
              <span>
                Khởi hành {formatVietnamDateTime(review.scheduleStartAtUtc)} &mdash;{' '}
                {formatVietnamDateTime(review.scheduleEndAtUtc)} (giờ Việt Nam)
              </span>
              <ReviewDeadline deadlineUtc={review.acknowledgementDeadlineUtc} status={review.status} />
            </div>
          </div>
        </div>
      </div>

      {/* Operating Principle + Escalation Note */}
      <div className="space-y-2.5">
        {review.escalatedAtUtc && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-[#DCE2DD] border-l-4 border-l-[#C8233F] bg-white px-4 py-3 text-xs text-[#1C2928] shadow-xs">
            <span className="material-symbols-outlined mt-0.5 shrink-0 text-[18px] text-[#C8233F]" aria-hidden="true">
              notification_important
            </span>
            <div>
              <span className="font-bold">Đã chuyển cấp xử lý</span>
              <span className="text-[#5B6E69]">
                {' '}lúc {formatVietnamDateTime(review.escalatedAtUtc)}
                {review.escalationContact ? ` · ${review.escalationContact}` : ''}.
              </span>
            </div>
          </div>
        )}
        <div className="flex items-center gap-2.5 rounded-2xl border border-[#E6D4BC] bg-[#FDF8F1] px-4 py-3 text-xs text-[#7D4B24]">
          <span className="material-symbols-outlined shrink-0 text-[18px]" aria-hidden="true">
            shield
          </span>
          <span>
            <strong>Nguyên tắc vận hành:</strong> Thời tiết không tự động thay đổi trạng thái tour. Chỉ đơn vị tổ chức tour mới có quyền quyết định hủy hoặc dừng tour sau khi xem xét tác động.
          </span>
        </div>
      </div>

      {/* Action Success Banner */}
      {actionSuccessResult && (
        <div className="space-y-1 rounded-2xl border border-[#B6E7D3] bg-[#E5F6EF] p-4 text-[#0E7A56] shadow-xs">
          <div className="flex items-center gap-2 text-sm font-extrabold">
            <span className="material-symbols-outlined text-[#0E7A56]" aria-hidden="true">
              check_circle
            </span>
            <span>
              Thao tác thành công:{' '}
              {actionSuccessResult.action === 'CancelBeforeDeparture'
                ? 'Đã hủy trước khởi hành'
                : 'Đã dừng khẩn cấp tour'}
            </span>
          </div>
          <p className="text-xs text-[#1C2928]">
            Mã thao tác: <strong>{actionSuccessResult.operationId}</strong> &bull; Đơn hủy/gián đoạn:{' '}
            {actionSuccessResult.affectedBookingCount}
          </p>
          {refundResult && <p className="text-xs text-[#5B6E69]">{refundResult}</p>}
        </div>
      )}

      {/* Coastal 8 / 4 Balanced Detail Layout matching UpdateCouponView */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* Left 8 Cols: Weather Risk, Progression, Acknowledgement, Emergency Decision Form & Evidence */}
        <div className="space-y-4 lg:col-span-8">
          <WeatherEventSummary review={review} hideTourHeader />

          {canDecide && selectedImpact && selectedImpact.action === 'CancelBeforeDeparture' ? (
            <CancelBeforeDepartureForm
              impact={selectedImpact}
              onSuccess={handleActionSuccess}
              onCancel={() => setSelectedImpact(null)}
            />
          ) : canDecide && selectedImpact && selectedImpact.action === 'EmergencyStopActive' ? (
            <EmergencyStopForm
              impact={selectedImpact}
              onSuccess={handleActionSuccess}
              onCancel={() => setSelectedImpact(null)}
            />
          ) : (
            <AcknowledgeReviewForm review={review} onAcknowledge={handleAcknowledge} />
          )}

          {hasTerminalSchedule && (
            <EmergencyEvidenceEditor
              tourId={review.tourId}
              scheduleId={review.tourScheduleId}
              onSuccess={() => {}}
            />
          )}
        </div>

        {/* Right 4 Cols: Dark Coastal Teal Impact Summary Card */}
        <aside className="space-y-4 lg:sticky lg:top-20 lg:col-span-4">
          {canDecide && showEmergencyFlow ? (
            <div className="space-y-3">
              <EmergencyImpactPanel
                tourId={review.tourId}
                scheduleId={review.tourScheduleId}
                onProceed={(impact) => setSelectedImpact(impact)}
              />
              {!selectedImpact && (
                <button
                  type="button"
                  onClick={() => setShowEmergencyFlow(false)}
                  className="w-full rounded-xl border border-[#DCE2DD] bg-white py-2.5 text-xs font-bold text-[#5B6E69] transition hover:text-[#1C2928]"
                >
                  Đóng bảng tính tác động
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4 rounded-2xl border border-[#DCE2DD] bg-white p-4 text-xs shadow-xs">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold uppercase tracking-wider text-[#5B6E69]">
                  Tóm tắt vận hành
                </span>
                <span className="font-semibold text-[#174B4A]">Dữ liệu máy chủ</span>
              </div>

              <div className="space-y-3 rounded-2xl bg-[#103B39] p-4 text-white">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-white/65">
                    LỊCH #{review.tourScheduleId}
                  </span>
                  <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold">
                    {departureStatusLabel(review.scheduleStatus)}
                  </span>
                </div>

                <div>
                  <div className="text-base font-extrabold leading-snug">
                    {canDecide ? 'Quyết định vận hành khẩn cấp' : 'Hồ sơ cảnh báo đã đóng'}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-white/75">
                    {canDecide
                      ? 'Kiểm tra số đơn hàng, hành khách và phiên đang chạy từ máy chủ trước khi chọn hủy hoặc dừng tour.'
                      : 'Hồ sơ đã hoàn tất rà soát hoặc lịch khởi hành đã có quyết định cuối cùng.'}
                  </p>
                </div>

                <div className="border-t border-white/15 pt-2 text-[11px] font-semibold text-[#A7E3CA]">
                  {review.officialVietnamRiskLevel !== null
                    ? `Rủi ro thiên tai: Cấp ${review.officialVietnamRiskLevel} / 5`
                    : 'Chờ đánh giá thực tế'}
                </div>
              </div>

              {canDecide && (
                <button
                  type="button"
                  onClick={() => setShowEmergencyFlow(true)}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#174B4A] px-4 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#103B39]"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    preview
                  </span>
                  <span>Mở tính toán tác động &amp; Quyết định</span>
                </button>
              )}

              {onBack ? (
                <button
                  type="button"
                  onClick={onBack}
                  className="w-full rounded-xl border border-[#DCE2DD] bg-white py-2.5 text-xs font-bold text-[#1C2928] transition hover:border-[#174B4A]"
                >
                  Quay lại danh sách
                </button>
              ) : (
                <Link
                  href="/partner/weather-safety-reviews"
                  className="block w-full rounded-xl border border-[#DCE2DD] bg-white py-2.5 text-center text-xs font-bold text-[#1C2928] transition hover:border-[#174B4A]"
                >
                  Quay lại danh sách
                </Link>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
