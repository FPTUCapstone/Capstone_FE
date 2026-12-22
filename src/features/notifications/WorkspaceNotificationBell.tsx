'use client';

import { useRouter } from 'next/navigation';
import type { AuthRole } from '@/features/auth/session/authSession';
import { useWebSession } from '@/features/auth/session/useWebSession';
import { ROUTES } from '@/lib/routes';
import { myRequestsHref } from '@/features/commercial-services/myRequestsHref';
import { notifyServiceBookingRefresh } from '@/features/commercial-services/serviceBookingSync';
import { OPERATOR_TOUR_ROUTES } from '@/features/operator/tours/routes';
import { NotificationBell } from './NotificationBell';
import { useNotificationInbox } from './useNotificationInbox';
import type { NotificationInboxItem } from './types';

const OPERATOR_TOUR_NOTIFICATION_TYPES = new Set([
  'TourApproved',
  'TourRejected',
  'TourPendingChangeApproved',
  'TourPendingChangeRejected',
]);

const TRAVELER_CANCELLED_BOOKING_TYPES = new Set([
  'EmergencyDepartureCancelled',
  'EmergencyDepartureStopped',
  'BookingCancelledByOperator',
]);

export function resolveNotificationHref(role: AuthRole, item: NotificationInboxItem): string | undefined {
  const id = item.relatedEntityId;
  if (role === 'Traveler' && item.relatedEntityType === 'Booking' && id) {
    if (TRAVELER_CANCELLED_BOOKING_TYPES.has(item.type)) return ROUTES.account.trips;
    // TM-247: the reminder asks for a review, and the ticket page has no review action.
    if (item.type === 'TripReviewReminder') return ROUTES.account.bookingReview('commerceBooking', id);
    return ROUTES.bookingTicket(id);
  }
  if (role === 'TourOperator' && item.type === 'BookingCancelledByTraveler' && item.relatedEntityType === 'Booking') {
    return ROUTES.partner.bookings;
  }
  if (role === 'TourOperator' && OPERATOR_TOUR_NOTIFICATION_TYPES.has(item.type)) {
    if (item.relatedEntityType === 'Tour' && id) return OPERATOR_TOUR_ROUTES.edit(id);
    if (item.relatedEntityType === 'TourPendingChangeSet') return OPERATOR_TOUR_ROUTES.list;
    return OPERATOR_TOUR_ROUTES.list;
  }
  if (role === 'TourOperator' && item.relatedEntityType === 'PostTripComplaint' && id) return ROUTES.partner.postTripComplaint(id);
  if (role === 'ServiceProvider' && item.relatedEntityType === 'ServiceBooking' && id) return ROUTES.provider.bookingDetail(id);
  if (role === 'ServiceProvider' && item.relatedEntityType === 'StayInquiry' && id) return `/provider/stays?requestId=${id}`;
  // TM-253: open the booking itself; the requests page moves to its tab and scrolls to it.
  if (role === 'Traveler' && item.relatedEntityType === 'ServiceBooking') {
    return id ? myRequestsHref(undefined, undefined, id) : ROUTES.serviceRequests;
  }
  if (role === 'Traveler' && item.relatedEntityType === 'StayInquiry' && id) return `/stays/requests?requestId=${id}`;
  if (role === 'Administrator' && item.type === 'EmergencyRefundReviewRequired') {
    return item.relatedEntityType === 'TourSchedule' && id
      ? `${ROUTES.admin.escalatedRefunds}?emergencyScheduleId=${id}`
      : ROUTES.admin.escalatedRefunds;
  }
}

export function WebSessionNotificationBell({ role }: { role: 'TourOperator' | 'ServiceProvider' }) {
  const { context } = useWebSession();
  if (context?.role !== role || context.mustChangePassword) return null;
  return <WorkspaceNotificationBell key={context.userId} role={role} />;
}

export function WorkspaceNotificationBell({ role, consoleSessionKey }: { role: AuthRole; consoleSessionKey?: number }) {
  const inbox = useNotificationInbox({ consoleSessionKey });
  const router = useRouter();

  async function open(item: NotificationInboxItem) {
    if (!item.isRead && !await inbox.markRead(item.id)) return;
    if (item.relatedEntityType === 'ServiceBooking') {
      notifyServiceBookingRefresh(item.relatedEntityId ?? undefined, 'notification-click');
    }
    const href = resolveNotificationHref(role, item);
    if (href) router.push(href);
  }

  return (
    <NotificationBell
      items={inbox.items}
      unreadCount={inbox.unreadCount}
      onMarkRead={inbox.markRead}
      onOpenItem={(item) => void open(item)}
      onOpen={inbox.refresh}
      unreadOnly={inbox.unreadOnly}
      onUnreadOnlyChange={inbox.setUnreadOnly}
      error={inbox.error}
      loading={inbox.loading}
      onRetry={inbox.refresh}
      onLoadMore={inbox.loadMore}
    />
  );
}
