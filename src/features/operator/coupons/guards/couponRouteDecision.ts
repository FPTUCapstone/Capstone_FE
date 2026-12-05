import { ROUTES } from '@/lib/routes';
import type { WebAuthContext } from '@/features/auth/session/authSession';

export type CouponRouteDecision = { action: 'allow' } | { action: 'redirect'; href: string };

/**
 * Access guard decision for Tour Operator Coupon Management routes (UC-38, UC-39, and list).
 * Follows BR-07: Only active, approved Tour Operators may access coupon management workspace.
 * All other states fail closed.
 */
export function couponRouteDecision(context: WebAuthContext | null): CouponRouteDecision {
  if (!context) {
    return { action: 'redirect', href: ROUTES.signIn };
  }
  if (context.role === 'Traveler') {
    return { action: 'redirect', href: ROUTES.home };
  }
  if (context.role === 'Administrator') {
    return { action: 'redirect', href: ROUTES.admin.dashboard };
  }
  if (context.role === 'Staff') {
    return { action: 'redirect', href: ROUTES.admin.staffDashboard };
  }
  if (context.role === 'ServiceProvider') {
    return { action: 'redirect', href: ROUTES.provider.bookings };
  }

  // Fails closed if not TourOperator or not Active status
  if (context.role !== 'TourOperator' || context.status !== 'Active') {
    return { action: 'redirect', href: ROUTES.signIn };
  }

  if (context.onboardingState === 'AwaitingSignature') {
    return { action: 'redirect', href: ROUTES.partner.contract };
  }

  // TourOperator requires approved application status and no unresolved application state
  const isApproved =
    context.applicationStatus === 'Approved' &&
    !context.applicationUnresolved &&
    (context.onboardingState === undefined || context.onboardingState === 'Active');
  if (isApproved) {
    return { action: 'allow' };
  }

  // PendingApproval, Rejected, or unresolved application states fail closed to application status screen
  return { action: 'redirect', href: ROUTES.partner.application };
}
