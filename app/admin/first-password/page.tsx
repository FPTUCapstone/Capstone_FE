import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { verifyAdminSessionFromCookies } from '@/lib/server/adminSession';
import { FirstPasswordView } from '@/features/auth/session/FirstPasswordView';

export const metadata = { title: 'Đổi mật khẩu tạm thời — Quản trị' };
export default async function AdminFirstPasswordPage() {
  const session = verifyAdminSessionFromCookies(await cookies());
  if (!session) redirect('/admin/login');
  const destination = session.role === 'Staff' ? '/admin/staff' : '/admin';
  if (!session.mustChangePassword) redirect(destination);
  return <FirstPasswordView administration destination={destination} />;
}
