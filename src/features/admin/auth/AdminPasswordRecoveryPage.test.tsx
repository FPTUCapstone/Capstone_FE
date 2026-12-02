import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { AdminPasswordRecoveryPage } from './AdminPasswordRecoveryPage';

describe('AdminPasswordRecoveryPage auth layout', () => {
  it('renders the split-screen administration recovery layout', () => {
    const { container } = render(<AdminPasswordRecoveryPage />);
    const page = container.firstElementChild;

    expect(page?.className).toContain('min-h-screen');
    expect(page?.className).toContain('grid');
    expect(screen.getByText('Khôi phục tài khoản quản trị')).toBeDefined();
    expect(screen.getByLabelText('Địa chỉ email')).toBeDefined();

    const backLink = screen.getByRole('link', { name: /quay lại đăng nhập quản trị/i });
    expect(backLink.getAttribute('href')).toBe('/admin/login');
  });
});
