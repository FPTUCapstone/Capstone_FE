import { ROUTES } from '@/lib/routes';
import type { AuthRole, WebAuthContext } from '../session/authSession';

export type RoleNavigationContext = Partial<
  Pick<WebAuthContext, 'role' | 'applicationStatus' | 'applicationUnresolved' | 'onboardingState'>
>;

export interface WorkspaceActionMeta {
  href: string;
  label: string;
  shortLabel: string;
  icon: string;
  badge: string;
}

/**
 * True only when the session belongs to an approved Tour Operator whose
 * onboarding (including contract signature when enforced) is active.
 */
export function isOperatorActive(context: RoleNavigationContext | null | undefined): boolean {
  if (!context || context.role !== 'TourOperator') return false;
  return (
    context.applicationStatus === 'Approved' &&
    !context.applicationUnresolved &&
    (context.onboardingState === undefined || context.onboardingState === 'Active')
  );
}

/**
 * True when an approved Tour Operator must complete contract signature before
 * entering the operational workspace.
 */
export function isOperatorAwaitingSignature(
  context: RoleNavigationContext | null | undefined,
): boolean {
  return context?.role === 'TourOperator' && context.onboardingState === 'AwaitingSignature';
}

/**
 * Traveler-only public CTAs (e.g. "Lập lịch trình", "Dùng làm điểm xuất phát",
 * "Yêu cầu của tôi") are visible to Guests (who can sign in as Travelers) and
 * authenticated Travelers, and hidden for authenticated management/partner roles.
 */
export function canAccessTravelerActions(
  status: string | undefined,
  context: Pick<RoleNavigationContext, 'role'> | null | undefined,
): boolean {
  if (status !== 'authenticated' || !context?.role) return true;
  return context.role === 'Traveler';
}

/**
 * Canonical workspace destination for any authenticated role, including Tour
 * Operator onboarding projections so redirects never bounce through `/partner`
 * into `/partner/contract` or `/partner/application`.
 */
export function getRoleWorkspaceDestination(
  context: RoleNavigationContext | null | undefined,
): string {
  if (!context?.role) return ROUTES.home;

  switch (context.role) {
    case 'Traveler':
      return ROUTES.home;
    case 'Administrator':
      return ROUTES.admin.dashboard;
    case 'Staff':
      return ROUTES.admin.staffDashboard;
    case 'ServiceProvider':
      return ROUTES.provider.bookings;
    case 'TourOperator': {
      if (context.onboardingState === 'AwaitingSignature') {
        return ROUTES.partner.contract;
      }
      if (
        context.onboardingState === 'AwaitingReview' ||
        context.onboardingState === 'Rejected' ||
        context.onboardingState === 'Unresolved' ||
        context.applicationUnresolved ||
        context.applicationStatus === 'PendingApproval' ||
        context.applicationStatus === 'Rejected'
      ) {
        return ROUTES.partner.application;
      }
      return ROUTES.partner.dashboard;
    }
    default:
      return ROUTES.home;
  }
}

export function getRoleDisplayLabel(role: AuthRole, locale: 'vi' | 'en' = 'vi'): string {
  if (locale === 'en') {
    switch (role) {
      case 'Traveler':
        return 'Traveler';
      case 'TourOperator':
        return 'Tour Operator';
      case 'Administrator':
        return 'Administrator';
      case 'Staff':
        return 'Staff';
      case 'ServiceProvider':
        return 'Service Provider';
    }
  }

  switch (role) {
    case 'Traveler':
      return 'Du khách';
    case 'TourOperator':
      return 'Đối tác lữ hành';
    case 'Administrator':
      return 'Quản trị viên';
    case 'Staff':
      return 'Nhân viên vận hành';
    case 'ServiceProvider':
      return 'Đối tác dịch vụ';
  }
}

export function getWorkspaceActionMeta(
  context: RoleNavigationContext | null | undefined,
  locale: 'vi' | 'en' = 'vi',
): WorkspaceActionMeta | null {
  if (!context?.role || context.role === 'Traveler') return null;

  const isEn = locale === 'en';
  const href = getRoleWorkspaceDestination(context);

  switch (context.role) {
    case 'Administrator':
      return {
        href,
        label: isEn ? 'Open Admin Console' : 'Vào Cổng quản trị',
        shortLabel: isEn ? 'Admin Console' : 'Quản trị viên',
        icon: 'admin_panel_settings',
        badge: isEn ? 'Admin' : 'Quản trị',
      };
    case 'Staff':
      return {
        href,
        label: isEn ? 'Open Staff Portal' : 'Vào Cổng nhân viên',
        shortLabel: isEn ? 'Staff Portal' : 'Cổng nhân viên',
        icon: 'badge',
        badge: isEn ? 'Staff' : 'Nhân viên',
      };
    case 'ServiceProvider':
      return {
        href,
        label: isEn ? 'Open Service Provider Portal' : 'Vào Cổng đối tác dịch vụ',
        shortLabel: isEn ? 'Provider Portal' : 'Đối tác dịch vụ',
        icon: 'room_service',
        badge: isEn ? 'Provider' : 'Dịch vụ',
      };
    case 'TourOperator': {
      if (context.onboardingState === 'AwaitingSignature') {
        return {
          href,
          label: isEn ? 'Sign Partner Contract' : 'Ký hợp đồng đối tác',
          shortLabel: isEn ? 'Partner Contract' : 'Hợp đồng đối tác',
          icon: 'draw',
          badge: isEn ? 'Awaiting Signature' : 'Chờ ký hợp đồng',
        };
      }
      if (context.onboardingState === 'Rejected' || context.applicationStatus === 'Rejected') {
        return {
          href,
          label: isEn ? 'Review & Resubmit Application' : 'Xem & nộp lại hồ sơ đối tác',
          shortLabel: isEn ? 'Partner Application' : 'Hồ sơ đối tác',
          icon: 'pending_actions',
          badge: isEn ? 'Needs Update' : 'Cần bổ sung',
        };
      }
      if (
        context.onboardingState === 'AwaitingReview' ||
        context.onboardingState === 'Unresolved' ||
        context.applicationUnresolved ||
        context.applicationStatus === 'PendingApproval'
      ) {
        return {
          href,
          label: isEn ? 'Track Partner Application' : 'Theo dõi hồ sơ đối tác',
          shortLabel: isEn ? 'Partner Application' : 'Hồ sơ đối tác',
          icon: 'pending_actions',
          badge: isEn ? 'Pending' : 'Chờ duyệt',
        };
      }
      return {
        href,
        label: isEn ? 'Open Partner Workspace' : 'Vào không gian đối tác',
        shortLabel: isEn ? 'Partner Workspace' : 'Quản lý đối tác',
        icon: 'storefront',
        badge: isEn ? 'Partner' : 'Đối tác',
      };
    }
    default:
      return null;
  }
}
