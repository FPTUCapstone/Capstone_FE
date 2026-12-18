import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { AdminDashboard } from '@/features/admin/dashboard/AdminDashboard';
import { adminDashboardEn } from '@/features/admin/dashboard/resources/en';
import { ROUTES } from '@/lib/routes';
import { ADMIN_ACCESS_TOKEN_COOKIE, verifyAdminSessionFromCookies } from '@/lib/server/adminSession';
import { fetchBackend } from '@/lib/server/backend';
import type { AdminDashboardSummary } from '@/features/admin/dashboard/types';

async function loadSummary(token: string): Promise<AdminDashboardSummary | null> {
  try {
    const response = await fetchBackend('/api/v1/admin/statistical-reports/dashboard', {
      headers: { Authorization: `Bearer ${token}` },
    }, 4000);
    if (!response.ok) return null;
    const data: Partial<AdminDashboardSummary> | null = await response.json();
    if (!data) return null;

    const counts = [
      data.travelers, data.newTravelers, data.publicTours, data.totalTours,
      data.activeOperators, data.pendingOperators, data.confirmedBookings,
    ];
    const dates = [data.windowStartUtc, data.asOfUtc];
    if (counts.some((count) => typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0)
      || dates.some((date) => typeof date !== 'string' || !Number.isFinite(Date.parse(date)))) {
      return null;
    }
    return data as AdminDashboardSummary;
  } catch {
    return null;
  }
}

export const metadata: Metadata = {
  title: adminDashboardEn.metadataTitle,
};

export default async function AdminConsolePage({
  searchParams,
}: { searchParams?: Promise<{ tab?: string | string[] }> } = {}) {
  let session: ReturnType<typeof verifyAdminSessionFromCookies> = null;
  let token: string | undefined;
  try {
    const store = await cookies();
    session = verifyAdminSessionFromCookies(store);
    token = store.get(ADMIN_ACCESS_TOKEN_COOKIE)?.value;
  } catch {
    session = null;
  }

  if (!session) {
    return redirect(`${ROUTES.admin.login}?returnUrl=${encodeURIComponent(ROUTES.admin.dashboard)}`);
  }

  if (session.role === 'Staff') {
    return redirect(ROUTES.admin.staffDashboard);
  }

  const tab = (await searchParams)?.tab;
  return (
    <AdminDashboard
      initialTab={tab === 'analytics' ? 'analytics' : 'overview'}
      summary={token ? await loadSummary(token) : null}
    />
  );
}
