'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { CHANNEL_LABELS, type ChannelStatus } from '@/features/operator/payment-settings/paymentChannel';
import { getChannel } from '@/features/operator/payment-settings/paymentChannelService';
import { getOperatorTours } from '@/features/operator/tours/services/operatorTourService';
import type { TourPackageDto } from '@/features/operator/tours/types/tourLifecycle';
import { ROUTES } from '@/lib/routes';

/**
 * TM-242 first-run checklist on the Tour Operator dashboard.
 * The dashboard is only reachable after the TripMate contract is signed, so the
 * steps start at the payOS channel, which gates tour submission
 * (`payment_channel_not_ready`). The Traveler contract stays optional.
 */

type TourStatus = TourPackageDto['status'];

interface OnboardingStep {
  id: string;
  title: string;
  description: string;
  actionLabel: string;
  href: string;
  done: boolean;
  /** Status shown instead of "Chưa xong" while the step is not done. */
  pendingLabel?: string;
}

const APPROVED_STATUSES: readonly TourStatus[] = ['Approved', 'Published'];

export function buildOperatorOnboardingSteps(channelStatus: ChannelStatus, tourStatuses: TourStatus[]): OnboardingStep[] {
  return [
    {
      id: 'payos',
      title: 'Kết nối kênh thanh toán payOS',
      description: 'Khách thanh toán thẳng vào tài khoản doanh nghiệp. Kênh cần ở trạng thái Sẵn sàng trước khi gửi tour xét duyệt.',
      actionLabel: 'Kết nối payOS',
      href: ROUTES.partner.paymentSettings,
      done: channelStatus === 'Ready',
      pendingLabel: CHANNEL_LABELS[channelStatus],
    },
    {
      id: 'create-tour',
      title: 'Tạo gói tour đầu tiên',
      description: 'Nhập lịch trình, giá, ảnh đại diện và ít nhất một lịch khởi hành trong tương lai.',
      actionLabel: 'Tạo gói tour',
      href: '/partner/tours/new',
      done: tourStatuses.length > 0,
    },
    {
      id: 'submit-tour',
      title: 'Gửi tour để xét duyệt',
      description: 'Đội ngũ kiểm duyệt kiểm tra nội dung trước khi tour hiển thị với du khách.',
      actionLabel: 'Mở danh sách tour',
      href: '/partner/tours',
      done: tourStatuses.some((status) => status !== 'Draft'),
    },
    {
      id: 'approved-tour',
      title: 'Có tour được duyệt',
      description: 'Tour được duyệt sẽ xuất hiện khi du khách tìm kiếm và bắt đầu nhận đặt chỗ.',
      actionLabel: 'Xem trạng thái tour',
      href: '/partner/tours',
      done: tourStatuses.some((status) => APPROVED_STATUSES.includes(status)),
    },
  ];
}

export function OperatorOnboardingChecklist() {
  // null while loading or after a failure: the dashboard renders without the checklist.
  const [steps, setSteps] = useState<OnboardingStep[] | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([getChannel(controller.signal), getOperatorTours()])
      .then(([channel, tours]) => {
        // A non-success tour result has no reliable list: stay hidden instead of claiming 0 tours.
        if (controller.signal.aborted || tours.status !== 'SUCCESS' || !tours.data) return;
        setSteps(buildOperatorOnboardingSteps(channel.status, tours.data.map((tour) => tour.status)));
      })
      .catch(() => {
        /* Status unavailable: keep the checklist hidden rather than show a wrong state. */
      });
    return () => controller.abort();
  }, []);

  if (steps === null) return null;
  const doneCount = steps.filter((step) => step.done).length;
  if (doneCount === steps.length) return null;
  const currentId = steps.find((step) => !step.done)?.id;

  return (
    <section aria-labelledby="operator-onboarding-heading" className="rounded-2xl border border-[#DCE2DD] bg-white p-5 shadow-xs sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 id="operator-onboarding-heading" className="text-lg font-extrabold tracking-tight text-[#1C2928]">
          Bắt đầu nhận khách trên TripMate
        </h2>
        <p className="text-sm font-semibold text-[#5B6E69]">{`Đã xong ${doneCount}/${steps.length} bước`}</p>
      </div>
      <ol className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {steps.map((step, index) => {
          const isCurrent = step.id === currentId;
          const titleId = `operator-onboarding-${step.id}`;
          return (
            <li
              key={step.id}
              aria-labelledby={titleId}
              aria-current={isCurrent ? 'step' : undefined}
              className={`flex flex-col rounded-xl border p-4 ${isCurrent ? 'border-[#174B4A] bg-[#F3F8F5]' : 'border-[#DCE2DD] bg-white'}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span aria-hidden="true" className="text-xs font-bold text-[#995436]">{String(index + 1).padStart(2, '0')}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    step.done ? 'bg-emerald-50 text-emerald-800' : 'bg-[#F7F5EF] text-[#5B6E69]'
                  }`}
                >
                  {step.done ? (
                    <>
                      <span aria-hidden="true">✓ </span>Đã xong
                    </>
                  ) : (
                    step.pendingLabel ?? 'Chưa xong'
                  )}
                </span>
              </div>
              <h3 id={titleId} className="mt-2 font-bold text-[#1C2928]">{step.title}</h3>
              <p className="mt-1 text-xs leading-5 text-[#5B6E69]">{step.description}</p>
              {!step.done && (
                <Link
                  href={step.href}
                  className={`mt-auto inline-flex min-h-11 items-center self-start pt-3 text-xs font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#174B4A] ${
                    isCurrent ? 'text-[#103B39] underline underline-offset-4' : 'text-[#174B4A]'
                  }`}
                >
                  {step.actionLabel}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
