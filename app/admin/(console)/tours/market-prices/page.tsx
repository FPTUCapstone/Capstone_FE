import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { AdminAccessDeniedView } from '@/features/admin/staff/components/AdminAccessDeniedView';
import { AdminTourMarketPricesView } from '@/features/admin/tour-market-prices/components/AdminTourMarketPricesView';
import { ROUTES } from '@/lib/routes';
import { verifyAdminSessionFromCookies } from '@/lib/server/adminSession';

export const metadata: Metadata = {
  title: 'So sánh giá tour với nơi bán khác | Quản trị TripMate',
};

export default async function AdminTourMarketPricesPage() {
  let session: ReturnType<typeof verifyAdminSessionFromCookies> = null;
  try {
    session = verifyAdminSessionFromCookies(await cookies());
  } catch {
    session = null;
  }

  if (!session) {
    return redirect(`${ROUTES.admin.login}?returnUrl=${encodeURIComponent(ROUTES.admin.tourMarketPrices)}`);
  }

  if (session.role !== 'Staff' && session.role !== 'Administrator') {
    return <AdminAccessDeniedView requiredRole="Staff" />;
  }

  return <AdminTourMarketPricesView />;
}
