import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { providerServerContext } from '@/features/hotel-service-provider/server/workflowProxy';
import { ProviderWorkspaceShell } from '@/features/hotel-service-provider/components/ProviderWorkspaceShell';

export default async function ProviderLayout({ children }: { children: ReactNode }) {
  let context;
  try { context = await providerServerContext(); }
  catch { return <p role="alert" className="p-8">Dịch vụ xác thực đang tạm gián đoạn. Vui lòng tải lại trang.</p>; }
  if (!context) redirect('/sign-in');
  if (context.role !== 'ServiceProvider') return <p role="alert" className="p-8">Không có quyền truy cập. Bạn cần tài khoản đối tác dịch vụ.</p>;
  if (context.mustChangePassword) redirect('/first-password');
  return (
    <ProviderWorkspaceShell userName={context.fullName} userEmail={context.email}>
      {children}
    </ProviderWorkspaceShell>
  );
}
