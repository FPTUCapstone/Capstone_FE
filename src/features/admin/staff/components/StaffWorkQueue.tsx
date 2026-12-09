'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { defaultActiveTripsSearch } from '@/features/admin/active-trips/activeTrips';
import { fetchActiveTrips } from '@/features/admin/active-trips/activeTripsService';
import { fetchPendingOperatorApplicationCount } from '@/features/admin/tour-operator-applications/api/tourOperatorApplicationApi';
import { fetchModerationQueue } from '@/features/admin/tour-reviews/services/pendingChangeModerationApi';
import { ROUTES } from '@/lib/routes';

/**
 * TM-243: pending Staff work at the top of the Staff dashboard.
 * Each queue loads on its own so one failing source never hides the others.
 */

type Count = { state: 'loading' } | { state: 'ready'; value: number } | { state: 'error' };

interface Queue {
  id: string;
  title: string;
  description: string;
  href: string;
  load: (signal: AbortSignal) => Promise<number>;
}

const QUEUES: readonly Queue[] = [
  {
    id: 'operator-applications',
    title: 'Hồ sơ Tour Operator chờ duyệt',
    description: 'Duyệt hoặc từ chối hồ sơ đăng ký đối tác.',
    href: ROUTES.admin.tourOperatorApplications,
    load: (signal) => fetchPendingOperatorApplicationCount(signal),
  },
  {
    id: 'tour-moderation',
    title: 'Tour chờ kiểm duyệt',
    description: 'Kiểm tra nội dung trước khi tour hiển thị với du khách.',
    href: ROUTES.admin.tourReviews,
    load: async (signal) => (await fetchModerationQueue({ page: 1, keyword: '' }, signal)).totalCount,
  },
  {
    id: 'trip-alerts',
    title: 'Chuyến đi có cảnh báo chưa xử lý',
    description: 'Theo dõi chuyến đang diễn ra có cảnh báo thời tiết hoặc sự cố.',
    href: `${ROUTES.admin.activeTrips}?alertState=WithOpenAlerts`,
    load: async (signal) =>
      (await fetchActiveTrips({ ...defaultActiveTripsSearch(), alertState: 'WithOpenAlerts' }, signal)).totalCount,
  },
];

export function StaffWorkQueue() {
  const [counts, setCounts] = useState<Record<string, Count>>({});

  useEffect(() => {
    const controller = new AbortController();
    for (const queue of QUEUES) {
      queue
        .load(controller.signal)
        .then((value) => {
          if (!controller.signal.aborted) setCounts((prev) => ({ ...prev, [queue.id]: { state: 'ready', value } }));
        })
        .catch(() => {
          if (!controller.signal.aborted) setCounts((prev) => ({ ...prev, [queue.id]: { state: 'error' } }));
        });
    }
    return () => controller.abort();
  }, []);

  return (
    <section aria-labelledby="staff-work-queue-heading" className="mb-10">
      <h2 id="staff-work-queue-heading" className="mb-4 text-lg font-extrabold tracking-tight text-[#1C2928] sm:text-xl">
        Việc đang chờ
      </h2>
      <ul className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {QUEUES.map((queue) => {
          const count = counts[queue.id] ?? { state: 'loading' };
          const titleId = `staff-queue-${queue.id}`;
          const hasWork = count.state === 'ready' && count.value > 0;
          return (
            <li
              key={queue.id}
              aria-labelledby={titleId}
              className={`flex flex-col rounded-2xl border p-5 shadow-xs ${hasWork ? 'border-[#E7C9B6] bg-[#FFFBF7]' : 'border-[#DCE2DD] bg-white'}`}
            >
              <h3 id={titleId} className="text-sm font-bold text-[#1C2928]">{queue.title}</h3>
              <p className="mt-2 text-3xl font-extrabold tabular-nums text-[#103B39]" aria-live="polite">
                {count.state === 'ready' ? count.value : count.state === 'error' ? '—' : '…'}
              </p>
              {count.state === 'error' && <p className="mt-1 text-xs font-semibold text-[#B42318]">Không tải được</p>}
              <p className="mt-1 text-xs leading-relaxed text-[#5B6E69]">{queue.description}</p>
              <Link
                href={queue.href}
                className="mt-auto inline-flex min-h-11 items-center self-start pt-3 text-xs font-bold text-[#174B4A] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#174B4A]"
              >
                Mở danh sách
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
