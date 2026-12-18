import { redirect } from 'next/navigation';
import { ROUTES } from '@/lib/routes';

export default function LegacyCreateCouponRedirectPage() {
  redirect(ROUTES.partner.createCoupon);
}
