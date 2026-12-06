import type { Metadata } from 'next';

import { PublicPasswordRecoveryPage } from '@/features/public/auth/PublicPasswordRecoveryPage';

export const metadata: Metadata = { title: 'Khôi phục mật khẩu' };

export default function ForgotPasswordPage() {
  return <PublicPasswordRecoveryPage />;
}
