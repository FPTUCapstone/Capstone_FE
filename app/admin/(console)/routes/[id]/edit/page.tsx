import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';

import { UpdateRouteView } from '@/features/admin/routes/components/UpdateRouteView';
import { AdminAccessDeniedView } from '@/features/admin/staff/components/AdminAccessDeniedView';
import { verifyAdminSessionFromCookies } from '@/lib/server/adminSession';

export const metadata: Metadata = {
  title: 'Update Route | TripMate Administration',
  description: 'Correct a route or change whether itinerary planning and navigation use it.',
};

export default async function UpdateRoutePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let session: ReturnType<typeof verifyAdminSessionFromCookies> = null;
  try {
    session = verifyAdminSessionFromCookies(await cookies());
  } catch {
    session = null;
  }

  if (!session) {
    return redirect(`/admin/login?returnUrl=${encodeURIComponent(`/admin/routes/${id}/edit`)}`);
  }

  if (session.role !== 'Staff') {
    return <AdminAccessDeniedView requiredRole="Staff" description="You do not have permission to access this function." />;
  }

  if (!/^[1-9]\d{0,15}$/.test(id) || !Number.isSafeInteger(Number(id))) notFound();
  return <UpdateRouteView routeId={Number(id)} />;
}
