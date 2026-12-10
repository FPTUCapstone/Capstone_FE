import { afterEach, describe, expect, it, vi } from 'vitest';
import { getChannel, submitChannel, verifyChannel } from './paymentChannelService';

afterEach(() => vi.unstubAllGlobals());
const channel = { status: 'Ready', allowedActions: [], channelId: 7 };
const credentials = { clientId: 'c', apiKey: 'k', checksumKey: 's', beneficiaryAccountNumber: '1', beneficiaryAccountName: 'N', beneficiaryBankCode: '970422' };
function respond() {
  const fetcher = vi.fn().mockImplementation(async () => Response.json(channel));
  vi.stubGlobal('fetch', fetcher);
  return fetcher;
}

describe('TM-231 channel service actors', () => {
  it('talks to the operator routes by default', async () => {
    const fetcher = respond();
    await getChannel();
    await submitChannel(credentials);
    await verifyChannel();
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
      '/api/operator/payment-channel', '/api/operator/payment-channel', '/api/operator/payment-channel/verify',
    ]);
  });

  it('talks to the provider routes for a Service Provider', async () => {
    const fetcher = respond();
    await getChannel(undefined, 'provider');
    await submitChannel(credentials, 'provider');
    await verifyChannel('provider');
    expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
      '/api/provider/payment-channel', '/api/provider/payment-channel', '/api/provider/payment-channel/verify',
    ]);
    expect(fetcher.mock.calls[1][1].method).toBe('PUT');
    expect(fetcher.mock.calls[2][1].method).toBe('POST');
  });
});
