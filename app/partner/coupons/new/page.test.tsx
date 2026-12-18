import { describe, expect, it, vi } from 'vitest';
import { ROUTES } from '@/lib/routes';

const { redirectMock } = vi.hoisted(() => ({
  redirectMock: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  redirect: redirectMock,
}));

import LegacyCreateCouponRedirectPage from './page';

describe('/partner/coupons/new legacy redirect', () => {
  it('redirects directly to production /partner/coupons/create', () => {
    LegacyCreateCouponRedirectPage();
    expect(redirectMock).toHaveBeenCalledWith(ROUTES.partner.createCoupon);
  });
});
