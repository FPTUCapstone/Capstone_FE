'use client';

import { useState } from 'react';
import Link from 'next/link';
import { PageHeader } from '@/components/layout/PageHeader';
import { buildBookingListUrl } from '@/features/operator/bookings/routes';
import { OPERATOR_TOUR_ROUTES, withTourDemoMode } from '../routes';
import type { TourLifecycleStatus, TourPackageDto } from '../types/tourLifecycle';
import { formatVietnamInstant, resolveScheduleTiming } from '../utils/departureTiming';
import { isLivePublishedTour, OperatorTourStatusBadge } from './OperatorTourStatusBadge';

interface OperatorTourDetailViewProps {
  tour: TourPackageDto;
  isDemo?: boolean;
}

const formatVnd = (amount: number) => `${amount.toLocaleString('vi-VN')} đ`;

export function OperatorTourDetailView({ tour, isDemo = false }: OperatorTourDetailViewProps) {
  const [nowMs] = useState(Date.now);
  const canEdit =
    tour.status === 'Draft' ||
    tour.status === 'Rejected' ||
    tour.status === 'Approved' ||
    tour.status === 'Published';
  const canSubmit = tour.status === 'Draft' || tour.status === 'Rejected';
  const canManageDepartures = tour.status === 'Approved' || tour.status === 'Published';
  const canViewBookings = canManageDepartures || tour.status === 'Inactive';
  const isLive = isLivePublishedTour(tour.status, tour.publishedAtUtc);

  return (
    <div className="space-y-6">
      <PageHeader
        backLink={{
          href: withTourDemoMode(OPERATOR_TOUR_ROUTES.list, isDemo),
          label: 'Quay lại danh sách gói tour',
        }}
        eyebrow={`Chi tiết gói tour · ${tour.tourCode} · v${tour.version}`}
        title={tour.title}
        badge={
          <OperatorTourStatusBadge
            status={tour.status as TourLifecycleStatus}
            publishedAtUtc={tour.publishedAtUtc}
          />
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canViewBookings && (
              <Link
                href={buildBookingListUrl({ tourId: tour.id, isDemo })}
                className="inline-flex min-h-9 items-center rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-[#1C2928] transition hover:border-[#174B4A]/40 hover:bg-[#F7F5EF]"
              >
                Khách đăng ký
              </Link>
            )}
            {canManageDepartures && (
              <Link
                href={withTourDemoMode(`${OPERATOR_TOUR_ROUTES.edit(tour.id)}?action=add-departure`, isDemo)}
                className="inline-flex min-h-9 items-center rounded-xl bg-[#174B4A] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#103B39]"
              >
                {isLive && tour.upcomingDepartureCount === 0 ? 'Thêm đợt' : 'Mở bán đợt mới'}
              </Link>
            )}
            {canEdit && (
              <Link
                href={withTourDemoMode(OPERATOR_TOUR_ROUTES.edit(tour.id), isDemo)}
                className="inline-flex min-h-9 items-center rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:border-[#174B4A]/40 hover:bg-[#F7F5EF]"
              >
                Chỉnh sửa
              </Link>
            )}
            {canSubmit && (
              <Link
                href={withTourDemoMode(OPERATOR_TOUR_ROUTES.submit(tour.id), isDemo)}
                className="inline-flex min-h-9 items-center rounded-xl bg-[#174B4A] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#103B39]"
              >
                Gửi duyệt
              </Link>
            )}
          </div>
        }
      />

      {tour.status === 'Rejected' && tour.rejectionReason?.trim() && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
          <p className="font-bold">Lý do từ chối</p>
          <p className="mt-1 whitespace-pre-wrap">{tour.rejectionReason.trim()}</p>
        </div>
      )}

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ['Điểm đến', tour.destination?.trim() || '—'],
          ['Thời lượng', `${tour.durationDays} ngày`],
          ['Giá người lớn', formatVnd(tour.basePrice)],
          ['Giá trẻ em', tour.childPrice ? formatVnd(tour.childPrice) : '—'],
        ].map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-[#DCE2DD] bg-white p-4 shadow-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#5B6E69]">{label}</p>
            <p className="mt-1.5 text-sm font-extrabold text-[#1C2928]">{value}</p>
          </div>
        ))}
      </section>

      <section className="rounded-2xl border border-[#DCE2DD] bg-white p-5 shadow-xs sm:p-6">
        <h2 className="text-sm font-extrabold text-[#1C2928]">Mô tả &amp; chính sách</h2>
        <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#4A5D58]">
          {tour.description?.trim() || 'Chưa có mô tả chi tiết.'}
        </p>
        {(tour.inclusions || tour.exclusions) && (
          <div className="mt-4 grid gap-4 border-t border-[#ECEEEB] pt-4 md:grid-cols-2">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#174B4A]">Bao gồm</h3>
              <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-[#4A5D58]">
                {tour.inclusions?.trim() || '—'}
              </p>
            </div>
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#5B6E69]">Không bao gồm</h3>
              <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-[#4A5D58]">
                {tour.exclusions?.trim() || '—'}
              </p>
            </div>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-[#DCE2DD] bg-white p-5 shadow-xs sm:p-6">
        <h2 className="text-sm font-extrabold text-[#1C2928]">
          Lịch khởi hành ({tour.schedules.length})
        </h2>
        {tour.schedules.length === 0 ? (
          <p className="mt-2 text-sm text-[#5B6E69]">Chưa có đợt khởi hành nào được thiết lập.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DCE2DD] bg-[#F7F5EF] text-[#5B6E69]">
                <tr>
                  <th className="px-3 py-2.5 font-bold">Khởi hành</th>
                  <th className="px-3 py-2.5 font-bold">Kết thúc</th>
                  <th className="px-3 py-2.5 font-bold">Hạn đăng ký</th>
                  <th className="px-3 py-2.5 font-bold">Điểm tập trung</th>
                  <th className="px-3 py-2.5 font-bold">Trạng thái</th>
                  <th className="px-3 py-2.5 text-right font-bold">Đã đặt / Tổng chỗ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEEEB]">
                {tour.schedules.map((schedule) => {
                  const timing = resolveScheduleTiming(schedule);
                  const endMs = timing.endAtUtc ? Date.parse(timing.endAtUtc) : NaN;
                  const deadlineMs = timing.effectiveDeadlineAtUtc ? Date.parse(timing.effectiveDeadlineAtUtc) : NaN;
                  const scheduleBadge =
                    schedule.status === 'Cancelled'
                      ? { label: 'Đã hủy', cls: 'bg-rose-50 text-rose-700 border-rose-200' }
                      : schedule.status === 'EmergencyStopped'
                        ? { label: 'Tạm dừng khẩn cấp', cls: 'bg-amber-50 text-amber-800 border-amber-200' }
                        : schedule.status === 'Completed' || (Number.isFinite(endMs) && endMs <= nowMs)
                          ? { label: 'Đã kết thúc', cls: 'bg-slate-100 text-slate-600 border-slate-200' }
                          : Number.isFinite(deadlineMs) && deadlineMs <= nowMs
                            ? { label: 'Đóng đăng ký', cls: 'bg-amber-50 text-amber-800 border-amber-200' }
                            : { label: 'Đang mở bán', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
                  return (
                    <tr key={schedule.id}>
                      <td className="px-3 py-2.5 font-semibold text-[#1C2928] whitespace-nowrap">
                        {formatVietnamInstant(timing.startAtUtc)}
                      </td>
                      <td className="px-3 py-2.5 text-[#5B6E69] whitespace-nowrap">
                        {formatVietnamInstant(timing.endAtUtc)}
                      </td>
                      <td className="px-3 py-2.5 text-[#5B6E69] whitespace-nowrap">
                        {formatVietnamInstant(timing.effectiveDeadlineAtUtc)}
                      </td>
                      <td className="px-3 py-2.5 text-[#1C2928]">{schedule.meetingPoint || '—'}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-bold ${scheduleBadge.cls}`}>
                          {scheduleBadge.label}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold text-[#1C2928] whitespace-nowrap">
                        {schedule.reservedCapacity ?? 0} / {schedule.totalCapacity}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-[#DCE2DD] bg-white p-5 shadow-xs sm:p-6">
        <h2 className="text-sm font-extrabold text-[#1C2928]">Lịch trình ({tour.itinerary.length} ngày)</h2>
        {tour.itinerary.length === 0 ? (
          <p className="mt-2 text-sm text-[#5B6E69]">Chưa có chi tiết lịch trình.</p>
        ) : (
          <div className="mt-3 space-y-4">
            {tour.itinerary.map((day) => (
              <div key={day.dayNo} className="rounded-xl border border-[#ECEEEB] bg-[#FAF9F5] p-4">
                <h3 className="text-xs font-extrabold text-[#103B39]">
                  Ngày {day.dayNo}{day.title ? `: ${day.title}` : ''}
                </h3>
                {day.activities.length === 0 ? (
                  <p className="mt-1.5 text-xs text-[#5B6E69]">Chưa có điểm dừng.</p>
                ) : (
                  <ul className="mt-2 space-y-1.5 text-xs text-[#1C2928]">
                    {day.activities.map((activity, index) => (
                      <li key={activity.id ?? `${day.dayNo}-${index}`} className="flex flex-wrap items-baseline gap-2">
                        <span className="font-mono font-bold text-[#174B4A]">{activity.time || '—'}</span>
                        <span className="font-semibold">{activity.poiName || 'Điểm dừng'}</span>
                        {activity.stayDurationMinutes ? (
                          <span className="text-[#5B6E69]">({activity.stayDurationMinutes} phút)</span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
