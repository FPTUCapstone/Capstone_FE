import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { VerificationPageShell } from './VerificationPageShell';

describe('VerificationPageShell', () => {
  it('keeps the approved verification presentation around the owned handler', () => {
    render(
      <VerificationPageShell>
        <div>Owned verification handler</div>
      </VerificationPageShell>,
    );

    expect(screen.getByText('Owned verification handler')).toBeDefined();
    expect(screen.getByText(/Cần trợ giúp\? Hãy liên hệ bộ phận Hỗ trợ khách hàng TripMate/)).toBeDefined();
    expect(screen.getAllByText('TripMate').length).toBeGreaterThan(0);
  });
});
