import React from 'react';
import type { WeatherSafetyReview } from '../types';
import { departureStatusLabel } from '@/features/operator/tours/emergency/departureStatusLabel';
import {
  formatVietnamDateTime,
  formatWeatherSource,
  weatherDirectiveLabel,
  weatherEventTypeLabel,
  weatherSeverityLabel,
} from '../weatherLabels';

interface WeatherEventSummaryProps {
  review: WeatherSafetyReview;
  hideTourHeader?: boolean;
  className?: string;
}

export function WeatherEventSummary({
  review,
  hideTourHeader = false,
  className = '',
}: WeatherEventSummaryProps) {
  const localizedEvent = weatherEventTypeLabel(review.eventType);
  const localizedSeverity = weatherSeverityLabel(review.severity);
  const localizedDirective = weatherDirectiveLabel(review.verifiedDirective);
  const sourceTag = formatWeatherSource(review.provider, review.providerEventId);

  return (
    <div className={`space-y-4 ${className}`}>
      {review.isWithdrawn && (
        <div className="flex items-start gap-3 rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-4 text-[#92400E] shadow-xs">
          <span className="material-symbols-outlined shrink-0 text-xl text-[#D97706]" aria-hidden="true">
            warning
          </span>
          <div className="text-sm">
            <p className="font-bold">Cảnh báo đã được nhà cung cấp rút lại</p>
            <p className="mt-0.5 text-xs text-[#92400E]/90">
              Nhà cung cấp đã hạ cấp hoặc hủy bỏ cảnh báo này. Tuy nhiên, hồ sơ vẫn được lưu lại
              để bạn đánh giá tình hình an toàn thực tế trước khi ra quyết định.
            </p>
          </div>
        </div>
      )}

      {/* Section 1: Vietnam Risk Classification */}
      <section className="space-y-4 rounded-2xl border border-[#DCE2DD] bg-white p-5 shadow-xs">
        {!hideTourHeader && (
          <div className="border-b border-[#ECEFE9] pb-4">
            <h2 className="text-xl font-extrabold text-[#1C2928]">{review.tourTitle}</h2>
            <div className="mt-1 flex flex-wrap items-center gap-2.5 text-xs text-[#5B6E69]">
              <span>Lịch khởi hành:</span>
              <span className="font-semibold text-[#1C2928]">
                {formatVietnamDateTime(review.scheduleStartAtUtc)} &mdash;{' '}
                {formatVietnamDateTime(review.scheduleEndAtUtc)} (giờ Việt Nam)
              </span>
              <span className="rounded-lg bg-[#F7F5EF] border border-[#DCE2DD] px-2 py-0.5 font-semibold text-[#174B4A]">
                {departureStatusLabel(review.scheduleStatus)}
              </span>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 text-sm font-extrabold text-[#1C2928]">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#E8F0EA] text-[#174B4A]">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                gavel
              </span>
            </span>
            <h3>1. Đánh giá rủi ro thiên tai Việt Nam</h3>
          </div>
          <span className="rounded-lg border border-[#DCE2DD] bg-[#F7F5EF] px-2.5 py-1 text-[11px] font-semibold text-[#5B6E69]">
            {sourceTag}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
          <div className="rounded-xl border border-[#ECEFE9] bg-[#FAF9F5] p-3">
            <span className="block text-[11px] text-[#5B6E69]">Cấp rủi ro thiên tai</span>
            <span className="mt-0.5 block text-base font-extrabold text-[#174B4A]">
              {review.officialVietnamRiskLevel !== null
                ? `Cấp ${review.officialVietnamRiskLevel}`
                : 'Chưa phân cấp'}
            </span>
            <span className="mt-0.5 block text-[11px] text-[#5B6E69]">{localizedSeverity}</span>
          </div>

          <div className="rounded-xl border border-[#ECEFE9] bg-[#FAF9F5] p-3">
            <span className="block text-[11px] text-[#5B6E69]">Cơ quan ban hành</span>
            <span className="mt-1 block font-bold leading-snug text-[#1C2928]">
              {review.originalAuthority || 'Cơ quan dự báo'}
            </span>
          </div>

          <div className="rounded-xl border border-[#ECEFE9] bg-[#FAF9F5] p-3">
            <span className="block text-[11px] text-[#5B6E69]">Chỉ thị chính thức</span>
            <span
              className={`mt-1 block font-bold leading-snug ${
                !review.verifiedDirective || review.verifiedDirective === 'None'
                  ? 'text-[#5B6E69]'
                  : review.verifiedDirective === 'Advisory'
                    ? 'text-[#1C2928]'
                    : 'text-[#995436]'
              }`}
            >
              {localizedDirective}
            </span>
          </div>
        </div>
      </section>

      {/* Section 2: Weather Progression & Schedule */}
      <section className="space-y-4 rounded-2xl border border-[#DCE2DD] bg-white p-5 text-xs shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 text-sm font-extrabold text-[#1C2928]">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#E8F0EA] text-[#174B4A]">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                thunderstorm
              </span>
            </span>
            <h3>2. Diễn biến thời tiết &amp; Lịch khởi hành</h3>
          </div>
          <span className="text-[11px] text-[#5B6E69]">Giờ Việt Nam (GMT+7)</span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div>
            <span className="block font-medium text-[#5B6E69]">Hiện tượng / Mức độ</span>
            <span className="mt-1 block font-bold text-[#1C2928]">
              {localizedEvent} &bull; Mức độ: {localizedSeverity}
            </span>
          </div>

          <div>
            <span className="block font-medium text-[#5B6E69]">Khu vực ảnh hưởng</span>
            <span className="mt-1 block font-bold text-[#1C2928]">
              {review.affectedAreaSummary || 'Chưa xác định cụ thể'}
            </span>
          </div>

          <div className="rounded-xl border border-[#ECEFE9] bg-[#FAF9F5] p-3 leading-relaxed text-[#1C2928] md:col-span-2">
            {review.description || 'Không có mô tả chi tiết từ nguồn cấp.'}
          </div>

          <div>
            <span className="block font-medium text-[#5B6E69]">Thời gian hiệu lực</span>
            <span className="mt-0.5 block font-semibold text-[#1C2928]">
              {formatVietnamDateTime(review.validFromUtc)} &mdash;{' '}
              {formatVietnamDateTime(review.validToUtc)}
            </span>
          </div>

          <div>
            <span className="block font-medium text-[#5B6E69]">Trạng thái lịch khởi hành</span>
            <span className="mt-0.5 block font-semibold text-[#1C2928]">
              {departureStatusLabel(review.scheduleStatus)}
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
