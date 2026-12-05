import { describe, expect, it } from 'vitest';
import { ROUTES } from '@/lib/routes';
import {
  canAccessTravelerActions,
  getRoleDisplayLabel,
  getRoleWorkspaceDestination,
  getWorkspaceActionMeta,
  isOperatorActive,
  isOperatorAwaitingSignature,
} from './roleNavigation';

describe('roleNavigation', () => {
  describe('canAccessTravelerActions', () => {
    it('allows guests and restoring sessions', () => {
      expect(canAccessTravelerActions('unauthenticated', null)).toBe(true);
      expect(canAccessTravelerActions('restoring', null)).toBe(true);
    });

    it('allows authenticated Traveler', () => {
      expect(canAccessTravelerActions('authenticated', { role: 'Traveler' })).toBe(true);
    });

    it.each(['TourOperator', 'Administrator', 'Staff', 'ServiceProvider'] as const)(
      'hides Traveler-only actions for authenticated %s',
      (role) => {
        expect(canAccessTravelerActions('authenticated', { role })).toBe(false);
      },
    );
  });

  describe('operator state predicates', () => {
    it('identifies active approved operator', () => {
      expect(
        isOperatorActive({
          role: 'TourOperator',
          applicationStatus: 'Approved',
          applicationUnresolved: false,
          onboardingState: 'Active',
        }),
      ).toBe(true);
      expect(
        isOperatorActive({
          role: 'TourOperator',
          applicationStatus: 'Approved',
          applicationUnresolved: false,
        }),
      ).toBe(true);
    });

    it('does not treat AwaitingSignature operator as active workspace operator', () => {
      const awaiting = {
        role: 'TourOperator' as const,
        applicationStatus: 'Approved' as const,
        applicationUnresolved: false,
        onboardingState: 'AwaitingSignature' as const,
      };
      expect(isOperatorActive(awaiting)).toBe(false);
      expect(isOperatorAwaitingSignature(awaiting)).toBe(true);
    });

    it('does not treat PendingApproval, Rejected, or unresolved operators as active', () => {
      expect(
        isOperatorActive({
          role: 'TourOperator',
          applicationStatus: 'PendingApproval',
          applicationUnresolved: false,
        }),
      ).toBe(false);
      expect(
        isOperatorActive({
          role: 'TourOperator',
          applicationStatus: 'Rejected',
          applicationUnresolved: false,
        }),
      ).toBe(false);
      expect(
        isOperatorActive({
          role: 'TourOperator',
          applicationStatus: null,
          applicationUnresolved: true,
        }),
      ).toBe(false);
    });
  });

  describe('getRoleWorkspaceDestination', () => {
    it('routes each role and operator onboarding state to its canonical workspace', () => {
      expect(getRoleWorkspaceDestination(null)).toBe(ROUTES.home);
      expect(getRoleWorkspaceDestination({ role: 'Traveler' })).toBe(ROUTES.home);
      expect(getRoleWorkspaceDestination({ role: 'Administrator' })).toBe(ROUTES.admin.dashboard);
      expect(getRoleWorkspaceDestination({ role: 'Staff' })).toBe(ROUTES.admin.staffDashboard);
      expect(getRoleWorkspaceDestination({ role: 'ServiceProvider' })).toBe(ROUTES.provider.bookings);
      expect(
        getRoleWorkspaceDestination({
          role: 'TourOperator',
          applicationStatus: 'Approved',
          onboardingState: 'AwaitingSignature',
        }),
      ).toBe(ROUTES.partner.contract);
      expect(
        getRoleWorkspaceDestination({
          role: 'TourOperator',
          applicationStatus: 'PendingApproval',
          onboardingState: 'AwaitingReview',
        }),
      ).toBe(ROUTES.partner.application);
      expect(
        getRoleWorkspaceDestination({
          role: 'TourOperator',
          applicationStatus: 'Rejected',
          onboardingState: 'Rejected',
        }),
      ).toBe(ROUTES.partner.application);
      expect(
        getRoleWorkspaceDestination({
          role: 'TourOperator',
          applicationStatus: null,
          applicationUnresolved: true,
        }),
      ).toBe(ROUTES.partner.application);
      expect(
        getRoleWorkspaceDestination({
          role: 'TourOperator',
          applicationStatus: 'Approved',
          onboardingState: 'Active',
        }),
      ).toBe(ROUTES.partner.dashboard);
      expect(getRoleWorkspaceDestination({ role: 'TourOperator' })).toBe(ROUTES.partner.dashboard);
    });
  });

  describe('getWorkspaceActionMeta', () => {
    it('returns null for guest and Traveler', () => {
      expect(getWorkspaceActionMeta(null)).toBeNull();
      expect(getWorkspaceActionMeta({ role: 'Traveler' })).toBeNull();
    });

    it('returns contract signing metadata for AwaitingSignature TourOperator', () => {
      const meta = getWorkspaceActionMeta({
        role: 'TourOperator',
        applicationStatus: 'Approved',
        onboardingState: 'AwaitingSignature',
      });
      expect(meta?.href).toBe(ROUTES.partner.contract);
      expect(meta?.label).toMatch(/Ký hợp đồng/i);
    });

    it('returns portal metadata for Staff, Administrator, and ServiceProvider', () => {
      expect(getWorkspaceActionMeta({ role: 'Staff' })?.href).toBe(ROUTES.admin.staffDashboard);
      expect(getWorkspaceActionMeta({ role: 'Administrator' })?.href).toBe(ROUTES.admin.dashboard);
      expect(getWorkspaceActionMeta({ role: 'ServiceProvider' })?.href).toBe(ROUTES.provider.bookings);
    });
  });

  describe('getRoleDisplayLabel', () => {
    it('formats Vietnamese and English role names', () => {
      expect(getRoleDisplayLabel('TourOperator', 'vi')).toBe('Đối tác lữ hành');
      expect(getRoleDisplayLabel('ServiceProvider', 'vi')).toBe('Đối tác dịch vụ');
      expect(getRoleDisplayLabel('Staff', 'vi')).toBe('Nhân viên vận hành');
      expect(getRoleDisplayLabel('Administrator', 'en')).toBe('Administrator');
    });
  });
});
