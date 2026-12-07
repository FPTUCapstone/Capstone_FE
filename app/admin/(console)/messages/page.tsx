import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { AdminMessagesWorkspace } from '@/features/admin/messages/AdminMessagesWorkspace';
import { ROUTES } from '@/lib/routes';
import { verifyAdminSessionFromCookies } from '@/lib/server/adminSession';

export default async function AdminMessagesPage() {
  let session: ReturnType<typeof verifyAdminSessionFromCookies> = null;
  try {
    session = verifyAdminSessionFromCookies(await cookies());
  } catch {
    session = null;
  }

  if (!session || !session.userId) {
    return redirect(ROUTES.admin.login);
  }

  const fullName = session.role === 'Staff' ? 'Nhân viên TripMate' : 'Quản trị viên TripMate';
  return (
    <AdminMessagesWorkspace
      userId={session.userId}
      role={session.role}
      fullName={fullName}
    />
  );
}
