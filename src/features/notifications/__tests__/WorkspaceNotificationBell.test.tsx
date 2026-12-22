import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { subscribeServiceBookingRefresh } from '@/features/commercial-services/serviceBookingSync';
import { resolveNotificationHref, WorkspaceNotificationBell } from '../WorkspaceNotificationBell';
import type { NotificationInboxItem } from '../types';

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  markRead: vi.fn(),
  items: [] as NotificationInboxItem[],
}));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock('../useNotificationInbox', () => ({
  useNotificationInbox: () => ({
    items: mocks.items,
    unreadCount: mocks.items.filter((i) => !i.isRead).length,
    markRead: mocks.markRead,
    refresh: vi.fn(),
  }),
}));

const baseItem = (overrides: Partial<NotificationInboxItem>): NotificationInboxItem => ({
  id: 1,
  type: 'TourApproved',
  title: 'Notification title',
  body: 'Notification body',
  relatedEntityType: 'Tour',
  relatedEntityId: 42,
  createdAtUtc: '2026-11-25T10:00:00Z',
  isRead: false,
  ...overrides,
});

describe('WorkspaceNotificationBell', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.items = [{
      id: 55,
      type: 'MSG205',
      title: 'New service booking request',
      body: 'New booking request SR-42 for Double room on 2026-11-26.',
      relatedEntityType: 'ServiceBooking',
      relatedEntityId: 42,
      createdAtUtc: '2026-11-25T10:00:00Z',
      isRead: false,
    }];
  });

  it('marks MSG205 as read before opening the Provider booking detail', async () => {
    mocks.markRead.mockResolvedValue(true);
    render(<WorkspaceNotificationBell role="ServiceProvider" />);
    fireEvent.click(screen.getByRole('button', { name: 'Thông báo' }));
    fireEvent.click(screen.getByRole('button', { name: /New service booking request/ }));

    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/provider/bookings/42'));
    expect(mocks.markRead).toHaveBeenCalledWith(55);
    expect(mocks.markRead.mock.invocationCallOrder[0]).toBeLessThan(mocks.push.mock.invocationCallOrder[0]);
  });

  it('opens the review form from a review reminder and the ticket from a departure reminder (TM-247)', () => {
    expect(resolveNotificationHref('Traveler', baseItem({ type: 'TripReviewReminder', relatedEntityType: 'Booking', relatedEntityId: 88 }))).toBe('/account/reviews/commerceBooking/88');
    expect(resolveNotificationHref('Traveler', baseItem({ type: 'TripDepartureReminder', relatedEntityType: 'Booking', relatedEntityId: 88 }))).toBe('/bookings/88/ticket');
    expect(resolveNotificationHref('Traveler', baseItem({ type: 'TripReviewReminder', relatedEntityType: 'Booking', relatedEntityId: null }))).toBeUndefined();
  });

  it('resolves operator tour and pending-change notification hrefs accurately (A-13)', () => {
    expect(resolveNotificationHref('TourOperator', baseItem({ type: 'TourApproved', relatedEntityType: 'Tour', relatedEntityId: 42 }))).toBe('/partner/tours/42/edit');
    expect(resolveNotificationHref('TourOperator', baseItem({ type: 'TourRejected', relatedEntityType: 'Tour', relatedEntityId: 42 }))).toBe('/partner/tours/42/edit');
    expect(resolveNotificationHref('TourOperator', baseItem({ type: 'TourPendingChangeApproved', relatedEntityType: 'Tour', relatedEntityId: 42 }))).toBe('/partner/tours/42/edit');
    expect(resolveNotificationHref('TourOperator', baseItem({ type: 'TourPendingChangeRejected', relatedEntityType: 'Tour', relatedEntityId: 42 }))).toBe('/partner/tours/42/edit');
    expect(resolveNotificationHref('TourOperator', baseItem({ type: 'TourPendingChangeApproved', relatedEntityType: 'TourPendingChangeSet', relatedEntityId: 99 }))).toBe('/partner/tours');
    expect(resolveNotificationHref('TourOperator', baseItem({ type: 'TourPendingChangeRejected', relatedEntityType: 'TourPendingChangeSet', relatedEntityId: 99 }))).toBe('/partner/tours');
    expect(resolveNotificationHref('Traveler', baseItem({ type: 'TourRejected', relatedEntityType: 'Tour', relatedEntityId: 42 }))).toBeUndefined();
    expect(resolveNotificationHref('Traveler', baseItem({ type: 'EmergencyDepartureCancelled', relatedEntityType: 'Booking', relatedEntityId: 88 }))).toBe('/account/trips');
    expect(resolveNotificationHref('Traveler', baseItem({ type: 'EmergencyDepartureStopped', relatedEntityType: 'Booking', relatedEntityId: 88 }))).toBe('/account/trips');
    expect(resolveNotificationHref('Traveler', baseItem({ type: 'BookingCancelledByOperator', relatedEntityType: 'Booking', relatedEntityId: 88 }))).toBe('/account/trips');
    expect(resolveNotificationHref('TourOperator', baseItem({ type: 'BookingCancelledByTraveler', relatedEntityType: 'Booking', relatedEntityId: 88 }))).toBe('/partner/bookings');
  });

  it('takes the Traveler from a service booking notice to the page where it is paid or cancelled (TM-231)', () => {
    expect(resolveNotificationHref('Traveler', baseItem({ type: 'ServiceBookingRequestUpdated', relatedEntityType: 'ServiceBooking', relatedEntityId: 42 }))).toBe('/services/requests?booking=42');
    expect(resolveNotificationHref('Traveler', baseItem({ type: 'ServiceBookingRequestUpdated', relatedEntityType: 'ServiceBooking', relatedEntityId: null }))).toBe('/services/requests');
  });

  it('navigates TourOperator to tour edit on TourRejected and to tours list on TourPendingChangeRejected with TourPendingChangeSet (A-13)', async () => {
    mocks.markRead.mockResolvedValue(true);
    mocks.items = [
      baseItem({
        id: 71,
        type: 'TourRejected',
        title: 'Gói tour bị từ chối',
        relatedEntityType: 'Tour',
        relatedEntityId: 42,
      }),
      baseItem({
        id: 72,
        type: 'TourPendingChangeRejected',
        title: 'Bản nháp thay đổi bị từ chối',
        relatedEntityType: 'TourPendingChangeSet',
        relatedEntityId: 99,
      }),
    ];

    render(<WorkspaceNotificationBell role="TourOperator" />);
    fireEvent.click(screen.getByRole('button', { name: 'Thông báo' }));
    fireEvent.click(screen.getByRole('button', { name: /Gói tour bị từ chối/ }));
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/partner/tours/42/edit'));
    expect(mocks.markRead).toHaveBeenCalledWith(71);

    fireEvent.click(screen.getByRole('button', { name: 'Thông báo' }));
    fireEvent.click(screen.getByRole('button', { name: /Bản nháp thay đổi bị từ chối/ }));
    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/partner/tours'));
    expect(mocks.markRead).toHaveBeenCalledWith(72);
  });

  it('broadcasts a booking refresh hint when opening a ServiceBooking notification even if already read', async () => {
    const listener = vi.fn();
    const off = subscribeServiceBookingRefresh(listener);
    try {
      mocks.items = [
        baseItem({
          id: 91,
          type: 'ServiceBookingRequestUpdated',
          title: 'Thay đổi đơn đã được chấp nhận',
          relatedEntityType: 'ServiceBooking',
          relatedEntityId: 240,
          isRead: true,
        }),
      ];
      render(<WorkspaceNotificationBell role="Traveler" />);
      fireEvent.click(screen.getByRole('button', { name: 'Thông báo' }));
      fireEvent.click(screen.getByRole('button', { name: /Thay đổi đơn đã được chấp nhận/ }));
      await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/services/requests?booking=240'));
      expect(listener).toHaveBeenCalledWith({ bookingId: 240, source: 'notification-click' });
    } finally {
      off();
    }
  });
});
