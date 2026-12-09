import type { Metadata } from 'next';

import { VerifyAccountPage } from '@/features/auth/verification/VerifyAccountPage';

export const metadata: Metadata = { title: 'Xác minh tài khoản' };

type PageProps = { searchParams: Promise<{ email?: string; delivery?: string; flow?: string; returnUrl?: string }> };

export default async function VerifyAccountRoute({ searchParams }: PageProps) {
  const { delivery, email, flow, returnUrl } = await searchParams;
  return <VerifyAccountPage email={email} deliveryFailed={delivery === 'failed'} flow={flow} returnUrl={returnUrl} />;
}
