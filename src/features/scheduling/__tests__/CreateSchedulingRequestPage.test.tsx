import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CreateSchedulingRequestPage } from '../components/CreateSchedulingRequestPage';

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mocks.push,
    replace: mocks.replace,
  }),
}));

const mockUseWebSession = vi.fn();

vi.mock('@/features/auth/session/useWebSession', () => ({
  useWebSession: () => mockUseWebSession(),
}));

vi.mock('@/components/navigation/PublicNavigation', () => ({
  PublicNavigation: () => <nav data-testid="public-navigation">Public Navigation</nav>,
}));

vi.mock('../components/CreateSchedulingRequestForm', () => ({
  CreateSchedulingRequestForm: ({
    userId,
    onSuccess,
    onSuccessTrip,
  }: {
    userId?: string | number | null;
    onSuccess?: (itinerary: { itineraryId: number }) => void;
    onSuccessTrip?: (trip: { days: Array<{ itineraryId: number }> }) => void;
  }) => (
    <div>
      <button data-testid="scheduling-form" onClick={() => onSuccess?.({ itineraryId: 88 })}>
        Form for user {userId}
      </button>
      <button
        data-testid="scheduling-trip-form"
        onClick={() => onSuccessTrip?.({ days: [{ itineraryId: 901 }, { itineraryId: 902 }] })}
      >
        Trip form
      </button>
    </div>
  ),
}));

describe('CreateSchedulingRequestPage (/plan - UC-10)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseWebSession.mockReturnValue({
      status: 'authenticated',
      context: {
        userId: 1,
        email: 'traveler@tripmate.vn',
        fullName: 'Nguyen Van A',
        role: 'Traveler',
        status: 'Active',
        accessToken: 'mock-token',
      },
    });
  });

  afterEach(() => {
    cleanup();
  });

  it('renders page layout for authenticated Traveler', () => {
    render(<CreateSchedulingRequestPage />);
    expect(screen.getByText('Lập lịch trình')).toBeDefined();
    expect(
      screen.getByRole('heading', { name: /Lên lịch trình chuyến đi của bạn/i, level: 1 }),
    ).toBeDefined();
    expect(screen.getByTestId('scheduling-form')).toBeDefined();
  });

  it('opens the generated itinerary immediately after successful creation', () => {
    render(<CreateSchedulingRequestPage />);
    screen.getByTestId('scheduling-form').click();

    expect(mocks.push).toHaveBeenCalledWith('/itinerary/88');
  });

  it('opens Day 1 itinerary immediately after successful multi-day trip creation', () => {
    render(<CreateSchedulingRequestPage />);
    screen.getByTestId('scheduling-trip-form').click();

    expect(mocks.push).toHaveBeenCalledWith('/itinerary/901');
  });

  it('renders restoring indicator while session is restoring', () => {
    mockUseWebSession.mockReturnValue({
      status: 'restoring',
      context: null,
    });

    render(<CreateSchedulingRequestPage />);
    expect(screen.getByText('Đang tải kế hoạch du lịch…')).toBeDefined();
  });

  it('redirects unauthenticated user to sign in with returnUrl', () => {
    mockUseWebSession.mockReturnValue({
      status: 'unauthenticated',
      context: null,
    });

    render(<CreateSchedulingRequestPage />);
    expect(mocks.replace).toHaveBeenCalledWith('/sign-in?returnUrl=%2Fplan');
  });

  it('redirects TourOperator to partner dashboard without rendering planner', () => {
    mockUseWebSession.mockReturnValue({
      status: 'authenticated',
      context: {
        userId: 2,
        email: 'operator@tripmate.vn',
        fullName: 'Operator User',
        role: 'TourOperator',
        status: 'Active',
        accessToken: 'operator-token',
      },
    });

    const { container } = render(<CreateSchedulingRequestPage />);
    expect(container.firstChild).toBeNull();
    expect(mocks.replace).toHaveBeenCalledWith('/partner');
  });

  it('redirects Administrator to admin dashboard without rendering planner', () => {
    mockUseWebSession.mockReturnValue({
      status: 'authenticated',
      context: {
        userId: 3,
        email: 'admin@tripmate.vn',
        fullName: 'Admin User',
        role: 'Administrator',
        status: 'Active',
        accessToken: 'admin-token',
      },
    });

    const { container } = render(<CreateSchedulingRequestPage />);
    expect(container.firstChild).toBeNull();
    expect(mocks.replace).toHaveBeenCalledWith('/admin');
  });

  // Audit 2026-12-02 bug #9: these roles cannot plan and were left on a blank page.
  it.each([
    ['Staff', '/admin/staff'],
    ['ServiceProvider', '/provider/bookings'],
  ])('redirects %s to its own workspace instead of a blank page', (role, destination) => {
    mockUseWebSession.mockReturnValue({
      status: 'authenticated',
      context: {
        userId: 4,
        email: 'other@tripmate.vn',
        fullName: 'Other Role',
        role,
        status: 'Active',
        accessToken: 'other-token',
      },
    });

    render(<CreateSchedulingRequestPage />);

    expect(mocks.replace).toHaveBeenCalledWith(destination);
  });

  it('redirects onboarding TourOperator directly to contract or application without double bouncing through /partner', () => {
    mockUseWebSession.mockReturnValue({
      status: 'authenticated',
      context: {
        userId: 5,
        email: 'awaiting@tripmate.vn',
        fullName: 'Pending Contract Operator',
        role: 'TourOperator',
        status: 'Active',
        applicationStatus: 'Approved',
        onboardingState: 'AwaitingSignature',
        accessToken: 'op-token',
      },
    });
    const { unmount } = render(<CreateSchedulingRequestPage />);
    expect(mocks.replace).toHaveBeenCalledWith('/partner/contract');
    unmount();

    vi.clearAllMocks();
    mockUseWebSession.mockReturnValue({
      status: 'authenticated',
      context: {
        userId: 6,
        email: 'review@tripmate.vn',
        fullName: 'Pending Review Operator',
        role: 'TourOperator',
        status: 'Active',
        applicationStatus: 'PendingApproval',
        onboardingState: 'AwaitingReview',
        accessToken: 'op-token-2',
      },
    });
    render(<CreateSchedulingRequestPage />);
    expect(mocks.replace).toHaveBeenCalledWith('/partner/application');
  });
});
