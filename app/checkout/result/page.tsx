import type { Metadata } from 'next';
import { Suspense } from 'react';

import { CheckoutResultPage } from '@/features/bookings/components/CheckoutResultPage';
import { getAndroidDownloadUrl } from '@/features/public/landing/androidDownload.server';

export const metadata: Metadata = {
  title: 'Kết quả thanh toán tour',
  description: 'Trạng thái xác thực giao dịch và kết quả thanh toán điện tử trên TripMate.',
};

export default async function CheckoutResultRoute() {
  const androidDownloadUrl = await getAndroidDownloadUrl();
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F7F5EF]">
          <div className="h-8 w-8 animate-spin rounded-full border-3 border-[#103B39] border-t-transparent" />
        </div>
      }
    >
      <CheckoutResultPage androidDownloadUrl={androidDownloadUrl} />
    </Suspense>
  );
}
