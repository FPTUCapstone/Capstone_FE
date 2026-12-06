import type { Metadata } from 'next';
import { Suspense, type ReactNode } from 'react';
import { CouponRouteGuard } from '@/features/operator/coupons/guards/CouponRouteGuard';
import { couponVi as couponEn } from '@/features/operator/coupons/resources/vi';

export const metadata: Metadata = {
  title: `${couponEn.metadata.title} | TripMate`,
  description: couponEn.metadata.description,
};

export default function PartnerCouponsLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={null}>
      <CouponRouteGuard>{children}</CouponRouteGuard>
    </Suspense>
  );
}
