import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';

import { AdminConsoleShell } from '@/features/admin/shared/components/AdminConsoleShell';
import { AdminAccessDeniedView } from '@/features/admin/staff/components/AdminAccessDeniedView';
import { UpdatePoiPage } from '@/features/admin/update-poi';
import { ROUTES } from '@/lib/routes';
import { verifyAdminSessionFromCookies } from '@/lib/server/adminSession';

import '@/features/admin/shared/styles/admin-theme.css';

export const metadata: Metadata = {
  title: 'Update Point of Interest (POI) | TripMate Admin',
  description: 'UC-52 (Screen #18): Update metadata, coordinates, tags, and opening hours for an existing Point of Interest.',
};

interface EditPoiRouteProps {
  params: Promise<{ id: string }>;
}

export default async function EditPoiPage({ params }: EditPoiRouteProps) {
  const { id } = await params;

  let session: ReturnType<typeof verifyAdminSessionFromCookies> = null;
  try {
    session = verifyAdminSessionFromCookies(await cookies());
  } catch {
    session = null;
  }

  if (!session) {
    return redirect(`${ROUTES.admin.login}?returnUrl=${encodeURIComponent(ROUTES.admin.editPoi(id))}`);
  }

  if (session.mustChangePassword) {
    return redirect('/admin/first-password');
  }

  if (session.role !== 'Staff' && session.role !== 'Administrator') {
    return (
      <div className="admin-theme min-h-screen bg-[#F7F5EF] text-[#1C2928]">
        <AdminAccessDeniedView
          requiredRoles={['Administrator', 'Staff']}
          description="Only active Staff and Administrator accounts can update Points of Interest."
        />
      </div>
    );
  }

  return (
    <div className="admin-theme min-h-screen bg-[#F7F5EF] text-[#1C2928]">
      <AdminConsoleShell role={session.role}>
        <UpdatePoiPage poiId={id} role={session.role} />
      </AdminConsoleShell>
    </div>
  );
}
