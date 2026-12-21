import type { TourScheduleDto } from '../types/tour';

export function isBookableSchedule(schedule: TourScheduleDto): boolean {
  return schedule.status === 'Available' && schedule.remainingSlots > 0 && schedule.bookable !== false;
}

export function scheduleBookingBlockLabel(schedule: TourScheduleDto): string {
  switch (schedule.bookingBlockedReason) {
    case 'tour_booking.booking_cutoff_reached': return 'Đã quá hạn đặt tour (72 giờ)';
    case 'tour_booking.operator_bookings_suspended': return 'Đơn vị tổ chức tạm ngừng nhận đơn';
    case 'tour_booking.itinerary_not_bookable': return 'Lịch trình chưa sẵn sàng để đặt';
    case 'tour_booking.schedule_not_open': return 'Đã đóng đăng ký';
    default:
      if (schedule.status === 'Scheduled') return 'Chưa xác định số chỗ';
      if (schedule.status === 'SoldOut' || schedule.remainingSlots <= 0) return 'Hết chỗ';
      return 'Đã đóng đăng ký';
  }
}

export function scheduleAvailabilityText(schedule: TourScheduleDto): string {
  const seats = `Còn ${schedule.remainingSlots} chỗ`;
  if (isBookableSchedule(schedule)) return seats;
  const reason = scheduleBookingBlockLabel(schedule);
  return schedule.remainingSlots > 0 ? `${reason} · ${seats}` : reason;
}
