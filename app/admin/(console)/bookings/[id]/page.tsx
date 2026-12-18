import { PlatformBookingDetailScreen } from '@/features/admin/platform-bookings/PlatformBookingDetailScreen';

export default async function PlatformBookingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PlatformBookingDetailScreen bookingId={id} />;
}
