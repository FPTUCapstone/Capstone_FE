'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useSyncExternalStore } from 'react';

import { PublicNavigation } from '@/components/navigation/PublicNavigation';
import { useWebSession } from '@/features/auth/session/useWebSession';
import { getRoleWorkspaceDestination } from '@/features/auth/routing/roleNavigation';
import { isBookingDemoAllowedInCurrentEnv } from '@/features/bookings/services/bookingApi';
import { ROUTES } from '@/lib/routes';
import { CheckoutResultView } from './CheckoutResultView';
import { roleLabel } from '@/lib/displayLabels';

function configuredAppOrigin(): string | null {
  const configuredUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!configuredUrl) return null;

  try {
    return new URL(configuredUrl).origin;
  } catch {
    return null;
  }
}

function isLoopbackHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
}

const subscribeNoop = () => () => {};

function useClientOrigin(): string | null {
  return useSyncExternalStore(
    subscribeNoop,
    () => window.location.origin,
    () => null,
  );
}

/**
 * Keeps PayOS callbacks on the public tunnel only long enough to move them
 * back to the authenticated application origin. Exported for regression tests.
 */
export function getCheckoutResultRedirectUrl(
  appOrigin: string | null,
  currentOrigin: string,
  callbackQuery: string,
): string | null {
  if (!appOrigin || currentOrigin === appOrigin) return null;

  try {
    const appHost = new URL(appOrigin).hostname;
    const currentHost = new URL(currentOrigin).hostname;
    // Never bounce between two local dev ports (e.g. localhost:3001 -> localhost:3000).
    if (isLoopbackHost(appHost) && isLoopbackHost(currentHost)) return null;
  } catch {
    return null;
  }

  const target = new URL(ROUTES.checkoutResult, appOrigin);
  target.search = callbackQuery;
  return target.toString();
}

export function CheckoutResultPage({ androidDownloadUrl }: { androidDownloadUrl?: string | null } = {}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { status, context } = useWebSession();

  const isDemo =
    searchParams.get('demo') === '1' && isBookingDemoAllowedInCurrentEnv();
  const appOrigin = configuredAppOrigin();
  const clientOrigin = useClientOrigin();
  const redirectUrl =
    clientOrigin === null
      ? null
      : getCheckoutResultRedirectUrl(appOrigin, clientOrigin, searchParams.toString());
  const mustReturnToAppOrigin = redirectUrl !== null;

  // PayOS must return to a public URL. During local development that URL is a
  // temporary tunnel, while the authenticated session belongs to localhost.
  // Move the callback, including bookingId and gateway parameters, back to the
  // configured app origin before checking the session.
  useEffect(() => {
    if (!redirectUrl) return;
    window.location.replace(redirectUrl);
  }, [redirectUrl]);

  // Auth Redirection
  useEffect(() => {
    if (mustReturnToAppOrigin || status === 'restoring') return;

    if (status === 'unauthenticated' && !isDemo) {
      const returnUrl = `/checkout/result${
        searchParams.toString() ? `?${searchParams.toString()}` : ''
      }`;
      router.replace(`${ROUTES.signIn}?returnUrl=${encodeURIComponent(returnUrl)}`);
    }
  }, [status, isDemo, mustReturnToAppOrigin, searchParams, router]);

  if (mustReturnToAppOrigin) {
    return (
      <div className="flex min-h-screen flex-col bg-[#F7F5EF]">
        <main className="flex flex-1 items-center justify-center p-8">
          <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#DCE2DD] bg-white px-8 py-6 shadow-soft">
            <div
              className="h-8 w-8 animate-spin rounded-full border-3 border-[#174B4A] border-t-transparent"
              aria-hidden="true"
            />
            <p className="text-xs font-semibold text-[#5B6E69]">Đang quay lại ứng dụng TripMate…</p>
          </div>
        </main>
      </div>
    );
  }

  if (status === 'restoring') {
    return (
      <div className="flex min-h-screen flex-col bg-[#F7F5EF]">
        <PublicNavigation />
        <main className="flex flex-1 items-center justify-center p-8">
          <div className="flex flex-col items-center gap-3">
            <div
              className="h-9 w-9 animate-spin rounded-full border-3 border-[#103B39] border-t-transparent"
              aria-hidden="true"
            />
            <p className="text-xs font-semibold text-[#5B6E69]">
              Đang xác thực thông tin tài khoản…
            </p>
          </div>
        </main>
      </div>
    );
  }

  // Role Access Guard: Tour Operator or Admin
  if (status === 'authenticated' && context && context.role !== 'Traveler') {
    return (
      <div className="min-h-screen bg-[#F7F5EF]">
        <PublicNavigation />
        <main className="mx-auto max-w-xl px-4 py-16 text-center">
          <div className="rounded-3xl border border-[#DCE2DD] bg-white p-8 shadow-sm">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 mb-4">
              <span className="material-symbols-outlined text-3xl">block</span>
            </div>
            <h2 className="text-lg font-bold text-[#1C2928] mb-2">
              Tài khoản không thuộc phạm vi Giao dịch Du khách
            </h2>
            <p className="text-xs text-[#5B6E69] leading-relaxed mb-6">
              Kết quả giao dịch tour chỉ áp dụng cho tài khoản Du khách. Bạn hiện đang
              đăng nhập với vai trò <strong className="text-[#1C2928]">{roleLabel(context.role)}</strong>.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <Link
                href={getRoleWorkspaceDestination(context)}
                className="rounded-xl bg-[#103B39] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#174B4A] transition"
              >
                Về Không gian làm việc ({roleLabel(context.role)})
              </Link>
              <Link
                href={ROUTES.home}
                className="rounded-xl border border-[#DCE2DD] px-5 py-2.5 text-xs font-bold text-[#1C2928] hover:bg-[#F7F5EF] transition"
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
    <div className="min-h-screen bg-[#F7F5EF]">
      <PublicNavigation />
      <main className="pb-16 pt-4">
        <CheckoutResultView androidDownloadUrl={androidDownloadUrl} />
      </main>
    </div>
  );
}
