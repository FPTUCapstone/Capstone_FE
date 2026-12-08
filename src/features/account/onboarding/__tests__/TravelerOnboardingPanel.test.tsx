import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthStorage, type AuthRole } from '@/features/auth/session/authSession';
import { ROUTES } from '@/lib/routes';
import { TravelerOnboardingPanel, onboardingDismissKey } from '../TravelerOnboardingPanel';

const apiMocks = vi.hoisted(() => ({
  getTravelPreferences: vi.fn(),
  webRefresh: vi.fn(),
}));

vi.mock('@/features/account/preferences/travelPreferencesApi', () => ({
  getTravelPreferences: apiMocks.getTravelPreferences,
}));

vi.mock('@/lib/authApi', () => ({
  webRefresh: apiMocks.webRefresh,
}));

const ANDROID_URL = 'https://example.test/tripmate.apk';

function signIn(role: AuthRole, userId = 10) {
  AuthStorage.accept(
    {
      userId,
      email: 'user@tripmate.vn',
      fullName: 'Test User',
      role,
      status: 'Active',
      applicationStatus: role === 'TourOperator' ? 'Approved' : null,
      applicationUnresolved: false,
      accessToken: 'token-123',
      accessTokenExpiresAtUtc: new Date(Date.now() + 60_000).toISOString(),
    },
    false,
  );
}

function preferences(interests: string[]) {
  return {
    ok: true as const,
    data: {
      interests,
      preferredTransportMode: null,
      travelPace: null,
      riskTolerance: null,
      foodPreferences: [],
      updatedAtUtc: null,
    },
  };
}

describe('TravelerOnboardingPanel (TM-232)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    AuthStorage.clear();
    window.localStorage.clear();
    apiMocks.webRefresh.mockRejectedValue(new Error('no session'));
  });

  afterEach(() => {
    cleanup();
    AuthStorage.clear();
    window.localStorage.clear();
  });

  it('invites a Traveler without interests to choose preferences', async () => {
    signIn('Traveler');
    apiMocks.getTravelPreferences.mockResolvedValue(preferences([]));

    render(<TravelerOnboardingPanel androidDownloadUrl={ANDROID_URL} />);

    expect(screen.getByRole('heading', { name: 'Bắt đầu với TripMate' })).toBeTruthy();
    const cta = await screen.findByRole('link', { name: 'Chọn sở thích' });
    expect(cta.getAttribute('href')).toBe(ROUTES.account.preferences);
    expect(screen.queryByText('đã xong')).toBeNull();
    expect(apiMocks.getTravelPreferences).toHaveBeenCalledTimes(1);
  });

  it('marks the preferences step done and hides the invitation when interests exist', async () => {
    signIn('Traveler');
    apiMocks.getTravelPreferences.mockResolvedValue(preferences(['beach']));

    render(<TravelerOnboardingPanel androidDownloadUrl={ANDROID_URL} />);

    expect(await screen.findByText('đã xong')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Chọn sở thích' })).toBeNull();
  });

  it('keeps the preferences step neutral when loading preferences fails', async () => {
    signIn('Traveler');
    apiMocks.getTravelPreferences.mockResolvedValue({ ok: false, kind: 'failure' });

    render(<TravelerOnboardingPanel androidDownloadUrl={ANDROID_URL} />);

    await waitFor(() => expect(apiMocks.getTravelPreferences).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('heading', { name: 'Bắt đầu với TripMate' })).toBeTruthy();
    expect(screen.queryByText('đã xong')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Chọn sở thích' })).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('links the tour and app steps, and hides the app step without a download URL', async () => {
    signIn('Traveler');
    apiMocks.getTravelPreferences.mockResolvedValue(preferences([]));

    const { rerender } = render(<TravelerOnboardingPanel androidDownloadUrl={ANDROID_URL} />);

    const tours = await screen.findByRole('link', { name: /Xem tour gợi ý cho bạn/ });
    expect(tours.getAttribute('href')).toBe(ROUTES.tours);
    const app = screen.getByRole('link', { name: /Tải App để dùng vé QR và dẫn đường/ });
    expect(app.getAttribute('href')).toBe(ANDROID_URL);

    rerender(<TravelerOnboardingPanel androidDownloadUrl={null} />);
    expect(screen.queryByRole('link', { name: /Tải App/ })).toBeNull();
  });

  it('stays hidden after dismissal for the same account', async () => {
    signIn('Traveler', 42);
    apiMocks.getTravelPreferences.mockResolvedValue(preferences([]));

    const { unmount } = render(<TravelerOnboardingPanel androidDownloadUrl={ANDROID_URL} />);
    await screen.findByRole('link', { name: 'Chọn sở thích' });

    fireEvent.click(screen.getByRole('button', { name: 'Ẩn hướng dẫn' }));

    expect(screen.queryByRole('heading', { name: 'Bắt đầu với TripMate' })).toBeNull();
    expect(window.localStorage.getItem(onboardingDismissKey(42))).toBe('1');

    unmount();
    apiMocks.getTravelPreferences.mockClear();
    render(<TravelerOnboardingPanel androidDownloadUrl={ANDROID_URL} />);
    expect(screen.queryByRole('heading', { name: 'Bắt đầu với TripMate' })).toBeNull();
    expect(apiMocks.getTravelPreferences).not.toHaveBeenCalled();
  });

  it('still shows for a different account on the same browser', async () => {
    window.localStorage.setItem(onboardingDismissKey(42), '1');
    signIn('Traveler', 7);
    apiMocks.getTravelPreferences.mockResolvedValue(preferences([]));

    render(<TravelerOnboardingPanel androidDownloadUrl={ANDROID_URL} />);

    expect(await screen.findByRole('heading', { name: 'Bắt đầu với TripMate' })).toBeTruthy();
  });

  it.each<AuthRole>(['TourOperator', 'Staff', 'Administrator', 'ServiceProvider'])(
    'renders nothing and does not call the API for %s',
    async (role) => {
      signIn(role);

      const { container } = render(<TravelerOnboardingPanel androidDownloadUrl={ANDROID_URL} />);

      await act(async () => {});
      expect(container.innerHTML).toBe('');
      expect(apiMocks.getTravelPreferences).not.toHaveBeenCalled();
    },
  );

  it('renders nothing for a Guest', async () => {
    const { container } = render(<TravelerOnboardingPanel androidDownloadUrl={ANDROID_URL} />);

    await waitFor(() => expect(apiMocks.webRefresh).toHaveBeenCalled());
    await act(async () => {});
    expect(container.innerHTML).toBe('');
    expect(apiMocks.getTravelPreferences).not.toHaveBeenCalled();
  });
});
