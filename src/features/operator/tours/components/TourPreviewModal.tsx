'use client';

import React, { useEffect, useState } from 'react';
import { getTourCategoryLabel } from '@/features/public/tours/utils/tourCategoryLabels';
import type { TourDepartureSchedule, TourItineraryDay } from '../types/tourLifecycle';
import { formatVietnamInstant, resolveScheduleTiming } from '../utils/departureTiming';

export interface TourPreviewData {
  title: string;
  destination: string;
  category?: string;
  durationDays: number;
  basePrice: number;
  childPrice?: number;
  description: string;
  highlights?: string;
  travellerRequirements?: string;
  inclusions?: string;
  exclusions?: string;
  allowDeposit?: boolean;
  depositPercent?: number | null;
  balanceDueDaysBeforeDeparture?: number | null;
  cancellationPolicy: string;
  itinerary: TourItineraryDay[];
  schedules: TourDepartureSchedule[];
  mediaUrls: string[];
}

interface TourPreviewModalProps {
  open: boolean;
  onClose: () => void;
  preview: TourPreviewData;
}

const formatVnd = (amount: number) => `${amount.toLocaleString('vi-VN')} đ`;

export function TourPreviewModal({ open, onClose, preview }: TourPreviewModalProps) {
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActivePhotoIndex(0);
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleClose = () => {
    setActivePhotoIndex(0);
    onClose();
  };

  if (!open) return null;

  const mediaCount = preview.mediaUrls.length;
  const safePhotoIndex = mediaCount > 0 ? ((activePhotoIndex % mediaCount) + mediaCount) % mediaCount : 0;
  const parseLines = (text?: string) =>
    text
      ? text
          .split(/\r?\n/)
          .map((line) => line.trim().replace(/^[-•*]\s*/, '').trim())
          .filter((line) => line.length > 0)
      : [];
  const highlightLines = parseLines(preview.highlights);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/55 p-4" role="presentation">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-preview-modal-title"
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-6 py-4">
          <div>
            <h2 id="tour-preview-modal-title" className="text-base font-extrabold text-[#1C2928]">
              Xem trước hiển thị trên trang Du khách
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Kiểm tra bố cục nội dung, lịch trình và giá vé trước khi gửi xét duyệt hoặc xuất bản.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Đóng xem trước"
            className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          {mediaCount > 0 && (
            <div className="space-y-2">
              <div className="relative overflow-hidden rounded-xl bg-slate-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={preview.mediaUrls[safePhotoIndex]}
                  alt={`${preview.title || 'Ảnh đại diện tour'} - ảnh ${safePhotoIndex + 1}`}
                  className="h-56 w-full object-cover"
                />
                {mediaCount > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setActivePhotoIndex((prev) => (prev - 1 + mediaCount) % mediaCount)}
                      aria-label="Ảnh trước"
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 grid h-8 w-8 place-items-center rounded-full bg-slate-900/65 text-white hover:bg-slate-900/85"
                    >
                      <span className="material-symbols-outlined text-[20px]" aria-hidden="true">chevron_left</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActivePhotoIndex((prev) => (prev + 1) % mediaCount)}
                      aria-label="Ảnh tiếp theo"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 grid h-8 w-8 place-items-center rounded-full bg-slate-900/65 text-white hover:bg-slate-900/85"
                    >
                      <span className="material-symbols-outlined text-[20px]" aria-hidden="true">chevron_right</span>
                    </button>
                    <span className="absolute right-2.5 bottom-2.5 rounded-lg bg-slate-900/75 px-2.5 py-0.5 text-[11px] font-bold text-white">
                      {safePhotoIndex + 1} / {mediaCount}
                    </span>
                  </>
                )}
              </div>
              {mediaCount > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {preview.mediaUrls.map((url, idx) => (
                    <button
                      key={`${url}-${idx}`}
                      type="button"
                      onClick={() => setActivePhotoIndex(idx)}
                      aria-label={`Xem ảnh ${idx + 1}`}
                      className={`h-12 w-16 shrink-0 overflow-hidden rounded-lg border-2 transition ${
                        idx === safePhotoIndex ? 'border-[#174B4A]' : 'border-transparent opacity-70 hover:opacity-100'
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={url} alt="" className="h-full w-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="space-y-2 border-b border-slate-100 pb-4">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {preview.destination && (
                <span className="rounded-md bg-teal-50 px-2.5 py-1 font-bold text-[#103B39]">
                  {preview.destination}
                </span>
              )}
              {preview.category && (
                <span className="rounded-md bg-slate-100 px-2.5 py-1 font-semibold text-slate-700">
                  {getTourCategoryLabel(preview.category)}
                </span>
              )}
              <span className="rounded-md bg-slate-100 px-2.5 py-1 font-semibold text-slate-700">
                {preview.durationDays} ngày
              </span>
            </div>
            <h3 className="text-xl font-black text-[#1C2928]">{preview.title || 'Chưa nhập tên tour'}</h3>
            <div className="flex flex-wrap items-baseline gap-4 pt-1">
              <span className="text-lg font-black text-[#174B4A]">
                Người lớn: {formatVnd(preview.basePrice || 0)}
              </span>
              {preview.childPrice !== undefined && (
                <span className="text-sm font-bold text-slate-700">
                  Trẻ em: {formatVnd(preview.childPrice)}
                </span>
              )}
            </div>
          </div>

          {highlightLines.length > 0 && (
            <div>
              <h4 className="text-sm font-bold text-[#1C2928]">Điểm nổi bật</h4>
              {highlightLines.length > 1 ? (
                <ul className="mt-1 list-disc space-y-1 pl-4 text-xs leading-relaxed text-slate-700">
                  {highlightLines.map((line, idx) => (
                    <li key={idx}>{line}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-700">{highlightLines[0]}</p>
              )}
            </div>
          )}

          <div>
            <h4 className="text-sm font-bold text-[#1C2928]">Mô tả chương trình</h4>
            <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-700">
              {preview.description || 'Chưa nhập mô tả chi tiết.'}
            </p>
          </div>

          <div>
            <h4 className="text-sm font-bold text-[#1C2928]">Lịch trình ({preview.itinerary.length} ngày)</h4>
            <div className="mt-2 space-y-3">
              {preview.itinerary.map((day) => (
                <div key={day.dayNo} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <p className="text-xs font-extrabold text-[#1C2928]">Ngày {day.dayNo}</p>
                  <ul className="mt-2 space-y-1.5 text-xs text-slate-700">
                    {day.activities.map((act) => (
                      <li key={act.id} className="flex flex-wrap gap-2">
                        <span className="font-mono font-bold text-[#174B4A]">{act.time || '--:--'}</span>
                        <span className="font-semibold">{act.poiName || 'Chưa chọn điểm dừng'}</span>
                        <span className="text-slate-500">({act.stayDurationMinutes} phút · {act.transport || 'Di chuyển'})</span>
                        {act.notes && <span className="text-slate-600">— {act.notes}</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h4 className="text-sm font-bold text-[#1C2928]">Lịch khởi hành ({preview.schedules.length} đợt)</h4>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {preview.schedules.map((sch) => {
                const timing = resolveScheduleTiming(sch);
                const hasPerSchedulePrice =
                  sch.adultPrice !== undefined ||
                  (sch.childPrice !== undefined && sch.childPrice !== null) ||
                  (sch.infantPrice !== undefined && sch.infantPrice !== null);
                const hasCoordinates =
                  sch.meetingLatitude !== undefined &&
                  sch.meetingLatitude !== null &&
                  sch.meetingLongitude !== undefined &&
                  sch.meetingLongitude !== null;
                return (
                  <div key={sch.id} className="rounded-xl border border-slate-200 p-3 text-xs">
                    <p className="font-bold text-slate-900">
                      {formatVietnamInstant(timing.startAtUtc)} → {formatVietnamInstant(timing.endAtUtc)}
                    </p>
                    <p className="mt-0.5 text-slate-600">
                      Sức chứa: {sch.totalCapacity} khách (tối thiểu {sch.minimumCapacity ?? 1})
                    </p>
                    {hasPerSchedulePrice && (
                      <p className="mt-0.5 text-slate-700">
                        {[
                          sch.adultPrice !== undefined ? `Người lớn: ${formatVnd(sch.adultPrice)}` : null,
                          sch.childPrice !== undefined && sch.childPrice !== null ? `Trẻ em: ${formatVnd(sch.childPrice)}` : null,
                          sch.infantPrice !== undefined && sch.infantPrice !== null ? `Em bé: ${formatVnd(sch.infantPrice)}` : null,
                        ].filter(Boolean).join(' · ')}
                      </p>
                    )}
                    {timing.effectiveDeadlineAtUtc && (
                      <p className="mt-0.5 text-slate-600">Ngừng nhận khách: {formatVietnamInstant(timing.effectiveDeadlineAtUtc)}</p>
                    )}
                    {sch.meetingPoint && (
                      <p className="mt-0.5 text-slate-600">Điểm đón: {sch.meetingPoint}</p>
                    )}
                    {hasCoordinates && (
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                        Tọa độ: {sch.meetingLatitude}, {sch.meetingLongitude}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs space-y-3">
            <div>
              <h4 className="font-bold text-[#1C2928]">Chính sách thanh toán &amp; đặt cọc</h4>
              <p className="mt-1 text-slate-700">
                {preview.allowDeposit && preview.depositPercent && preview.balanceDueDaysBeforeDeparture
                  ? `Cho phép đặt cọc ${preview.depositPercent}% khi đăng ký và tất toán phần còn lại chậm nhất trước ngày khởi hành ${preview.balanceDueDaysBeforeDeparture} ngày (đặt muộn hơn mốc tất toán thanh toán 100%).`
                  : 'Thanh toán toàn bộ 100% giá trị đơn khi đặt tour.'}
              </p>
            </div>
            <div>
              <h4 className="font-bold text-[#1C2928]">Chính sách hoàn hủy</h4>
              <p className="mt-1 whitespace-pre-line text-slate-700">
                {preview.cancellationPolicy || 'Chưa chọn chính sách hoàn hủy.'}
              </p>
            </div>
          </div>

          {(preview.inclusions || preview.exclusions || preview.travellerRequirements) && (
            <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-2">
              {preview.inclusions && (
                <div>
                  <h4 className="font-bold text-emerald-900">Bao gồm</h4>
                  <p className="mt-1 whitespace-pre-line text-slate-700">{preview.inclusions}</p>
                </div>
              )}
              {preview.exclusions && (
                <div>
                  <h4 className="font-bold text-rose-900">Không bao gồm</h4>
                  <p className="mt-1 whitespace-pre-line text-slate-700">{preview.exclusions}</p>
                </div>
              )}
              {preview.travellerRequirements && (
                <div className="sm:col-span-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                  <h4 className="font-bold text-amber-950">Lưu ý &amp; Yêu cầu du khách</h4>
                  <p className="mt-1 whitespace-pre-line text-amber-950/90">{preview.travellerRequirements}</p>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex justify-end border-t border-slate-100 bg-slate-50 px-6 py-3">
          <button
            type="button"
            onClick={handleClose}
            className="rounded-xl bg-[#174B4A] px-5 py-2 text-xs font-bold text-white hover:bg-[#103B39]"
          >
            Đóng xem trước
          </button>
        </div>
      </section>
    </div>
  );
}
