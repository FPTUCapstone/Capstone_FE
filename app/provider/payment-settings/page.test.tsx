import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ProviderPaymentSettingsPage from './page';

describe('Provider payment settings page (TM-231 W4)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('loads the provider channel from the provider route, not the operator one', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      Response.json({ status: 'NotConnected', allowedActions: ['submit_credentials'] }),
    );
    render(<ProviderPaymentSettingsPage />);
    expect(await screen.findByLabelText('Client ID')).toBeDefined();
    expect(screen.getByRole('heading', { name: 'Kết nối thanh toán payOS' })).toBeDefined();
    const urls = fetchMock.mock.calls.map(([input]) => String(input));
    expect(urls).toContain('/api/provider/payment-channel');
    expect(urls.some((url) => url.includes('/api/operator/'))).toBe(false);
  });
});
