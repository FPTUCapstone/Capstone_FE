import type { Metadata } from 'next';

import { TravelerRegistrationPage } from '@/features/traveler/registration/TravelerRegistrationPage';

export const metadata: Metadata = {
  title: 'Đăng ký Du khách',
  description: 'Lên lịch trình thông minh & khám phá trọn vẹn chuyến đi',
};

type RegisterPageProps = { searchParams: Promise<{ returnUrl?: string }> };

export default async function RegisterPage({ searchParams }: RegisterPageProps) {
  const { returnUrl } = await searchParams;
  return <TravelerRegistrationPage returnUrl={returnUrl} />;
}
