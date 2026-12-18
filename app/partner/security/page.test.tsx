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

vi.mock('@/features/operator/common/components/PartnerWorkspaceLayout', () => ({
  PartnerWorkspaceLayout: ({ children }: { children: React.ReactNode }) => <div data-testid="partner-layout">{children}</div>,
}));

vi.mock('@/features/account/security/ChangePasswordForm', () => ({
  ChangePasswordForm: ({ userDisplay }: { userDisplay?: { name?: string; role?: string } }) => (
    <div data-testid="change-password-form">
      {userDisplay?.name} ({userDisplay?.role})
    </div>
  ),
}));

import PartnerSecurityPage from './page';

describe('PartnerSecurityPage (/partner/security)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders self-service ChangePasswordForm for an authenticated TourOperator', () => {
    sessionMock.mockReturnValue({
      status: 'authenticated',
      context: { userId: 21, fullName: 'Da Nang Tours', email: 'op@test.com', role: 'TourOperator' },
    });

    render(<PartnerSecurityPage />);

    expect(screen.getByTestId('partner-layout')).toBeDefined();
    expect(screen.getByTestId('change-password-form').textContent).toContain('Da Nang Tours (TourOperator)');
  });
});
