'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { getTravelPreferences } from '@/features/account/preferences/travelPreferencesApi';
import { useWebSession } from '@/features/auth/session/useWebSession';
import { ROUTES } from '@/lib/routes';

/**
 * TM-232 first-run guide for a signed-in Traveler on `/`.
 * The dismissal flag is a per-account display preference only: no token or personal data.
 */
export function onboardingDismissKey(userId: number): string {
  return `tripmate.travelerOnboarding.dismissed.${userId}`;
}

function readDismissed(userId: number): boolean {
  try {
    return window.localStorage.getItem(onboardingDismissKey(userId)) === '1';
  } catch {
    return false;
  }
}

function writeDismissed(userId: number): void {
  try {
    window.localStorage.setItem(onboardingDismissKey(userId), '1');
  } catch {
    /* Storage unavailable: hiding still applies to this render. */
  }
}

/** `null` = unknown (loading or failed): the step stays neutral. */
type PreferencesState = boolean | null;

interface TravelerOnboardingPanelProps {
  androidDownloadUrl?: string | null;
}

export function TravelerOnboardingPanel({ androidDownloadUrl }: TravelerOnboardingPanelProps) {
  const { status, context } = useWebSession();
  const userId = status === 'authenticated' && context?.role === 'Traveler' ? context.userId : null;

  const [dismissedFor, setDismissedFor] = useState<number | null>(null);
  // Result is keyed by account so a stale answer never shows for another user.
  const [loaded, setLoaded] = useState<{ userId: number; value: PreferencesState } | null>(null);

  const dismissed = userId !== null && (dismissedFor === userId || readDismissed(userId));
  const visible = userId !== null && !dismissed;
  const hasPreferences: PreferencesState = loaded !== null && loaded.userId === userId ? loaded.value : null;

  useEffect(() => {
    if (!visible || userId === null) return;
    let active = true;
    void getTravelPreferences().then((result) => {
      if (!active) return;
      setLoaded({ userId, value: result.ok ? result.data.interests.length > 0 : null });
    });
    return () => {
      active = false;
    };
  }, [visible, userId]);

  if (!visible || userId === null) return null;

  function dismiss() {
    if (userId === null) return;
    writeDismissed(userId);
    setDismissedFor(userId);
  }

  const preferencesDone = hasPreferences === true;

  return (
    <section
      aria-labelledby="traveler-onboarding-heading"
      className="mx-auto mt-6 max-w-7xl px-4"
    >
      <div className="rounded-2xl border border-border bg-white px-5 py-6 sm:px-7">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
          <div>
            <h2
              id="traveler-onboarding-heading"
              className="font-[family-name:var(--font-bricolage)] text-2xl font-extrabold tracking-tight text-text-primary"
            >
              Bắt đầu với TripMate
            </h2>
            {hasPreferences === false && (
              <p className="mt-2 max-w-xl text-sm leading-relaxed text-text-secondary">
                Chọn sở thích để TripMate gợi ý tour hợp với bạn.
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {hasPreferences === false && (
              <Link
                href={ROUTES.account.preferences}
                className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-sm font-bold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                Chọn sở thích
              </Link>
            )}
            <button
              type="button"
              onClick={dismiss}
              className="inline-flex min-h-11 items-center text-sm font-semibold text-text-secondary underline decoration-border underline-offset-4 focus-visible:outline-2 focus-visible:outline-primary"
            >
              Ẩn hướng dẫn
            </button>
          </div>
        </div>

        <ol className="mt-5 grid gap-4 sm:grid-cols-3">
          <li className="border-t border-border pt-3">
            <span aria-hidden="true" className="block text-sm font-bold text-accent-text">01</span>
            <Link
              href={ROUTES.account.preferences}
              className="mt-1 inline-flex min-h-11 items-center gap-2 font-bold text-primary underline decoration-primary/40 underline-offset-4 focus-visible:outline-2 focus-visible:outline-primary"
            >
              Chọn sở thích du lịch
              {preferencesDone && (
                <span className="rounded-full bg-teal-50 px-2 py-0.5 text-xs font-semibold text-teal-800 no-underline">
                  <span aria-hidden="true">✓ </span>đã xong
                </span>
              )}
            </Link>
          </li>
          <li className="border-t border-border pt-3">
            <span aria-hidden="true" className="block text-sm font-bold text-accent-text">02</span>
            <Link
              href={ROUTES.tours}
              className="mt-1 inline-flex min-h-11 items-center font-bold text-primary underline decoration-primary/40 underline-offset-4 focus-visible:outline-2 focus-visible:outline-primary"
            >
              Xem tour gợi ý cho bạn
            </Link>
          </li>
          {androidDownloadUrl && (
            <li className="border-t border-border pt-3">
              <span aria-hidden="true" className="block text-sm font-bold text-accent-text">03</span>
              <a
                href={androidDownloadUrl}
                className="mt-1 inline-flex min-h-11 items-center font-bold text-primary underline decoration-primary/40 underline-offset-4 focus-visible:outline-2 focus-visible:outline-primary"
              >
                Tải App để dùng vé QR và dẫn đường
              </a>
            </li>
          )}
        </ol>
      </div>
    </section>
  );
}
