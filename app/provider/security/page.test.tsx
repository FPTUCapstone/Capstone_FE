import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { pushMock, replaceMock, sessionMock } = vi.hoisted(() => ({
  pushMock: vi.fn(),
  replaceMock: vi.fn(),
  sessionMock: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock }),
}));

vi.mock('@/features/auth/session/useWebSession', () => ({
  useWebSession: sessionMock,
}));

vi.mock('@/features/account/security/ChangePasswordForm', () => ({
  ChangePasswordForm: ({ userDisplay }: { userDisplay?: { name?: string; role?: string } }) => (
    <div data-testid="change-password-form">
      {userDisplay?.name} ({userDisplay?.role})
    </div>
  ),
}));

import ProviderSecurityPage from './page';

describe('ProviderSecurityPage (/provider/security)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders self-service ChangePasswordForm for an authenticated ServiceProvider', () => {
    sessionMock.mockReturnValue({
      status: 'authenticated',
      context: { userId: 31, fullName: 'Hoi An Cafe', email: 'sp@test.com', role: 'ServiceProvider' },
    });

    render(<ProviderSecurityPage />);

    expect(screen.getByTestId('change-password-form').textContent).toContain('Hoi An Cafe (ServiceProvider)');
  });
});
