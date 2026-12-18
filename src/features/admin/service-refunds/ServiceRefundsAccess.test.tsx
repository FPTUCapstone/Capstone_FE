import { beforeEach, describe, expect, it, vi } from 'vitest';
const { session, redirect } = vi.hoisted(() => ({ session: vi.fn(), redirect: vi.fn((path: string) => { throw new Error(`REDIRECT:${path}`); }) }));
vi.mock('next/headers', () => ({ cookies: vi.fn(async () => ({})) }));
vi.mock('next/navigation', () => ({ redirect }));
vi.mock('@/lib/server/adminSession', () => ({ verifyAdminSessionFromCookies: session }));
vi.mock('./ServiceRefundsScreen', () => ({ ServiceRefundsScreen: () => null }));
import Page from '../../../../app/admin/(console)/service-bookings/refunds/page';
import { AdminAccessDeniedView } from '@/features/admin/staff/components/AdminAccessDeniedView';
import { ServiceRefundsScreen } from './ServiceRefundsScreen';
import { ROUTES } from '@/lib/routes';

beforeEach(() => vi.clearAllMocks());
describe('Staff-only service refunds page', () => {
  it('redirects a guest to sign in, denies Administrator and lets Staff in', async () => {
    session.mockReturnValue(null);
    await expect(Page()).rejects.toThrow('REDIRECT:');
    session.mockReturnValue({ role: 'Administrator' });
    const denied = await Page();
    expect(denied.type).toBe(AdminAccessDeniedView);
    expect(denied.props.requiredRole).toBe('Staff');
    session.mockReturnValue({ role: 'Staff' });
    expect((await Page()).type).toBe(ServiceRefundsScreen);
  });
  it('has a route constant', () => { expect(ROUTES.admin.serviceRefunds).toBe('/admin/service-bookings/refunds'); });
});
