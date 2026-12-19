import type { BookingRequestItem } from '../types';

// A pickup or check-in date does not tell us when a multi-day service ends.
export function outcomeWindow(booking: BookingRequestItem, now: number) {
  const { useStage, serviceCategory } = booking;
  const beforeUse = !useStage || useStage === 'Ready' || useStage === 'Delivery';
  const showSection = booking.status === 'Confirmed' && beforeUse &&
    !(useStage && serviceCategory === 'Restaurant');
  const closes = Date.parse(booking.autoCompleteAtUtc ?? '');
  const opens = Date.parse(booking.outcomeAvailableAtUtc ?? '');
  const noShowOpens = Date.parse(booking.noShowAvailableAtUtc ?? '');
  // An open service record closes through handover, not through the legacy timer.
  const legacyOpen = !useStage && now < closes;
  return {
    beforeUse,
    showSection,
    opensAt: useStage ? booking.noShowAvailableAtUtc : opens < closes ? booking.outcomeAvailableAtUtc : undefined,
    expired: !useStage && now >= closes,
    canComplete: showSection && legacyOpen && now >= opens,
    canReportNoShow: showSection && (!!useStage || legacyOpen) && now >= noShowOpens,
  };
}
