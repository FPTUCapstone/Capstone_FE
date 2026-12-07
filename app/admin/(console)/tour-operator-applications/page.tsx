import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { TourOperatorApplicationListView } from '@/features/admin/tour-operator-applications/components/TourOperatorApplicationListView';
import { AdminAccessDeniedView } from '@/features/admin/staff/components/AdminAccessDeniedView';
import { ROUTES } from '@/lib/routes';
import { verifyAdminSessionFromCookies } from '@/lib/server/adminSession';

export const metadata: Metadata = {
  title: 'Hồ sơ nhà điều hành tour | TripMate',
  description: 'Danh sách hồ sơ đăng ký của nhà điều hành tour.',
};

export default async function TourOperatorApplicationsPage() {
  let session: ReturnType<typeof verifyAdminSessionFromCookies> = null;
  try {
    session = verifyAdminSessionFromCookies(await cookies());
  } catch {
    session = null;
  }

  if (!session) {
    return redirect(`${ROUTES.admin.login}?returnUrl=${encodeURIComponent(ROUTES.admin.tourOperatorApplications)}`);
  }

  if (session.role !== 'Staff') return <AdminAccessDeniedView requiredRole="Staff" />;

  return <TourOperatorApplicationListView />;
}
