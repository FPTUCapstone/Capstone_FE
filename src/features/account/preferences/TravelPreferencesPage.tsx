'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

import { FeedbackAlert } from '@/components/ui/FeedbackAlert';
import { AccountWorkspaceNav } from '@/features/account/common/AccountWorkspaceNav';
import { useAccountWorkspace } from '@/features/account/common/AccountWorkspaceContext';
import { useWebSession } from '@/features/auth/session/useWebSession';
import { getRoleWorkspaceDestination } from '@/features/auth/routing/roleNavigation';
import { ROUTES } from '@/lib/routes';

import { preferenceMessages } from './resources/messages';
import { TravelPreferencesForm } from './TravelPreferencesForm';
import { getTravelPreferenceOptions, getTravelPreferences } from './travelPreferencesApi';
import type { TravelPreferenceOptions, TravelPreferences } from './travelPreferencesTypes';

type LoadState =
  | { status: 'loading' }
  | { status: 'ready'; options: TravelPreferenceOptions; preferences: TravelPreferences }
  | { status: 'failure' }
  | { status: 'sessionExpired' }
  | { status: 'forbidden' };

const SIGN_IN_RETURN = `${ROUTES.signIn}?returnUrl=${encodeURIComponent(ROUTES.account.preferences)}`;

export function TravelPreferencesPage() {
  const router = useRouter();
  const { isInsideShell } = useAccountWorkspace();
  const { status, context } = useWebSession();
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [reloadToken, setReloadToken] = useState(0);
  const isTraveler = status === 'authenticated' && context?.role === 'Traveler';

  useEffect(() => {
    if (status === 'unauthenticated') {
      router.replace(SIGN_IN_RETURN);
    } else if (status === 'authenticated' && context && context.role !== 'Traveler') {
      router.replace(getRoleWorkspaceDestination(context));
    }
  }, [status, context, router]);

  useEffect(() => {
    if (!isTraveler) return undefined;
    let active = true;

    Promise.all([getTravelPreferenceOptions(), getTravelPreferences()])
      .then(([options, preferences]) => {
        if (!active) return;
        if (options.ok && preferences.ok) {
          setState({ status: 'ready', options: options.data, preferences: preferences.data });
          return;
        }
        const failed = [options, preferences].find((result) => !result.ok);
        const kind = failed && !failed.ok ? failed.kind : 'failure';
        setState({
          status: kind === 'sessionExpired' ? 'sessionExpired' : kind === 'forbidden' ? 'forbidden' : 'failure',
        });
      })
      .catch(() => {
        if (active) setState({ status: 'failure' });
      });

    return () => {
      active = false;
    };
  }, [isTraveler, reloadToken]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setReloadToken((value) => value + 1);
  }, []);

  if (status === 'restoring' || (isTraveler && state.status === 'loading')) {
    return (
      <div className="min-h-screen bg-[#F7F5EF] text-[#1C2928]" lang="vi">
        <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12" role="status" aria-label="Đang tải sở thích du lịch…">
          <div className="animate-pulse rounded-2xl border border-[#DCE2DD] bg-white p-6 space-y-6 sm:p-8">
            <div className="space-y-2 border-b border-[#DCE2DD] pb-4">
              <div className="h-6 w-48 rounded-lg bg-[#E5E9E6]" />
              <div className="h-3.5 w-72 max-w-full rounded-lg bg-[#E5E9E6]" />
            </div>
            <div className="space-y-3">
              <div className="h-4 w-40 rounded bg-[#E5E9E6]" />
              <div className="h-2 w-full rounded-full bg-[#E5E9E6]" />
              <div className="h-10 w-full rounded-xl bg-[#E5E9E6]" />
              <div className="flex flex-wrap gap-2 pt-1">
                <div className="h-9 w-20 rounded-lg bg-[#E5E9E6]" />
                <div className="h-9 w-24 rounded-lg bg-[#E5E9E6]" />
                <div className="h-9 w-28 rounded-lg bg-[#E5E9E6]" />
                <div className="h-9 w-20 rounded-lg bg-[#E5E9E6]" />
                <div className="h-9 w-24 rounded-lg bg-[#E5E9E6]" />
              </div>
            </div>
            <div className="space-y-3 border-t border-[#DCE2DD] pt-4">
              <div className="h-4 w-36 rounded bg-[#E5E9E6]" />
              <div className="grid grid-cols-3 gap-2">
                <div className="h-10 rounded-xl bg-[#E5E9E6]" />
                <div className="h-10 rounded-xl bg-[#E5E9E6]" />
                <div className="h-10 rounded-xl bg-[#E5E9E6]" />
              </div>
            </div>
            <span className="sr-only">Đang tải sở thích du lịch…</span>
          </div>
        </div>
      </div>
    );
  }

  if (!isTraveler || !context) {
    return null;
  }

  const content = (
    <>
      {!isInsideShell && (
        <nav aria-label="Đường dẫn điều hướng" className="mb-6 flex items-center gap-2 text-xs font-semibold text-[#5B6E69]">
          <Link href={ROUTES.home} className="hover:text-[#174B4A] hover:underline">
            Trang chủ
          </Link>
          <span aria-hidden="true">/</span>
          <Link href={ROUTES.account.profile} className="hover:text-[#174B4A] hover:underline">
            Tài khoản
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-[#1C2928]">Sở thích du lịch</span>
        </nav>
      )}

      {/* Account Workspace Navigation Tabs (suppressed automatically inside shell) */}
      <AccountWorkspaceNav activeTab="preferences" />

      <section className="rounded-2xl border border-[#DCE2DD] bg-white p-6 shadow-xs sm:p-8">
        <header className="mb-6 flex flex-wrap items-start justify-between gap-3 border-b border-[#DCE2DD] pb-4">
          <div>
            <h1 className="text-xl font-black tracking-tight text-[#1C2928] sm:text-2xl">Sở thích du lịch</h1>
            <p className="mt-1 text-xs text-[#5B6E69] sm:text-sm">
              Thiết lập gu du lịch để TripMate gợi ý tour và sắp xếp lịch trình hợp với bạn hơn.
            </p>
          </div>
          <span className="rounded-full bg-[#E8F0EA] px-2.5 py-1 text-[11px] font-semibold text-[#174B4A]">
            Không bắt buộc
          </span>
        </header>

        {state.status === 'ready' ? (
          <TravelPreferencesForm
            options={state.options}
            initialPreferences={state.preferences}
            onAccessProblem={(kind) => setState({ status: kind })}
            onNavigate={(href) => router.push(href)}
          />
        ) : null}

        {state.status === 'failure' ? (
          <div className="space-y-3">
            <FeedbackAlert tone="error">{preferenceMessages.locked.MSG127}</FeedbackAlert>
            <button
              type="button"
              onClick={retry}
              className="inline-flex min-h-[44px] items-center rounded-xl border border-[#DCE2DD] bg-white px-4 py-2.5 text-xs font-semibold text-[#1C2928] hover:bg-[#F7F5EF]"
            >
              Thử lại
            </button>
          </div>
        ) : null}

        {state.status === 'sessionExpired' ? (
          <div className="space-y-3">
            <FeedbackAlert tone="warning">{preferenceMessages.locked.MSG125}</FeedbackAlert>
            <Link
              href={SIGN_IN_RETURN}
              className="inline-flex min-h-[44px] items-center rounded-xl bg-[#174B4A] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#103B39]"
            >
              Đăng nhập lại
            </Link>
          </div>
        ) : null}

        {state.status === 'forbidden' ? (
          <FeedbackAlert tone="error">{preferenceMessages.locked.MSG126}</FeedbackAlert>
        ) : null}
      </section>
    </>
  );

  if (isInsideShell) {
    return <div className="w-full">{content}</div>;
  }

  return (
    <div className="min-h-screen bg-[#F7F5EF] text-[#1C2928]" lang="vi">
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        {content}
      </main>
    </div>
  );
}
