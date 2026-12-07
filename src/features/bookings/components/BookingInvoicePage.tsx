'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

import { getRoleWorkspaceDestination } from '@/features/auth/routing/roleNavigation';
import { useWebSession } from '@/features/auth/session/useWebSession';
import { roleLabel } from '@/lib/displayLabels';
import { ROUTES } from '@/lib/routes';

import { BookingInvoiceView } from './BookingInvoiceView';

interface BookingInvoicePageProps {
  bookingId: string;
}

export function BookingInvoicePage({ bookingId }: BookingInvoicePageProps) {
  const router = useRouter();
  const { status, context } = useWebSession();
  const pagePath = ROUTES.bookingInvoice(bookingId);

  useEffect(() => {
    if (status === 'restoring') return;
    if (status === 'unauthenticated') {
      router.replace(`${ROUTES.signIn}?returnUrl=${encodeURIComponent(pagePath)}`);
    }
  }, [status, pagePath, router]);

  if (status === 'restoring') {
    return (
      <div className="flex min-h-screen flex-col bg-[#f8fafc]">
        <main className="flex flex-1 items-center justify-center p-8">
          <div className="flex flex-col items-center gap-3">
            <div
              className="h-9 w-9 animate-spin rounded-full border-3 border-[#103B39] border-t-transparent"
              aria-hidden="true"
            />
            <p className="text-xs font-semibold text-slate-500">
              Đang xác thực thông tin tài khoản…
            </p>
          </div>
        </main>
      </div>
    );
  }

  if (status === 'authenticated' && context && context.role !== 'Traveler') {
    return (
      <div className="min-h-screen bg-[#f8fafc]">
        <main className="mx-auto max-w-xl px-4 py-16 text-center">
          <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
              <span className="material-symbols-outlined text-3xl">block</span>
            </div>
            <h2 className="mb-2 text-lg font-bold text-slate-900">
              Tài khoản không thuộc phạm vi Hoá đơn Du khách
            </h2>
            <p className="mb-6 text-xs leading-relaxed text-slate-600">
              Hoá đơn đặt tour chỉ hiển thị cho tài khoản Du khách. Bạn hiện đang đăng nhập với vai trò{' '}
              <strong className="text-slate-900">{roleLabel(context.role)}</strong>.
            </p>
            <div className="flex flex-col justify-center gap-3 sm:flex-row">
              <Link
                href={getRoleWorkspaceDestination(context)}
                className="rounded-xl bg-[#103B39] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#174B4A]"
              >
                Về Không gian làm việc ({roleLabel(context.role)})
              </Link>
              <Link
                href={ROUTES.home}
                className="rounded-xl border border-slate-200 px-5 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
              >
                Về Trang chủ
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f8fafc]">
      <main className="pb-16 pt-4">
        <BookingInvoiceView bookingId={bookingId} returnPath={pagePath} />
      </main>
    </div>
  );
}
