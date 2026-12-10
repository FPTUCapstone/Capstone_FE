import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { AdminAccessDeniedView } from '@/features/admin/staff/components/AdminAccessDeniedView';
import { ServiceRefundsScreen } from '@/features/admin/service-refunds/ServiceRefundsScreen';
import { ROUTES } from '@/lib/routes';
import { verifyAdminSessionFromCookies } from '@/lib/server/adminSession';

export const metadata: Metadata = { title: 'Hoàn tiền dịch vụ chờ xử lý | TripMate Admin' };

/** TM-231 S6: the backend allows Staff only, so an Administrator is denied like on other Staff-only pages. */
export default async function ServiceRefundsPage() {
  const session = verifyAdminSessionFromCookies(await cookies());
  if (!session) return redirect(`${ROUTES.admin.login}?returnUrl=${encodeURIComponent(ROUTES.admin.serviceRefunds)}`);
  if (session.role !== 'Staff') return <AdminAccessDeniedView requiredRole="Staff" />;
  return <ServiceRefundsScreen />;
}
