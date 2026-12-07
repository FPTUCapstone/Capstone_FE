import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockCookiesGet = vi.fn();
const mockFetchBackend = vi.fn();
const mockIsSameOrigin = vi.fn();

vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: mockCookiesGet }),
}));
vi.mock('@/lib/server/backend', () => ({
  fetchBackend: (...args: unknown[]) => mockFetchBackend(...args),
}));
vi.mock('@/lib/server/adminSession', () => ({
  isSameOriginRequest: (...args: unknown[]) => mockIsSameOrigin(...args),
}));

import {
  proxyDownloadBookingInvoicePdf,
  proxyGetBookingInvoice,
  proxyResendBookingInvoiceEmail,
} from './invoiceProxy';

function refreshSuccessResponse() {
  return new Response(
    JSON.stringify({ data: { accessToken: 'traveler-jwt', role: 'Traveler' } }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
}

describe('invoiceProxy', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCookiesGet.mockReturnValue({ value: 'refresh-cookie-value' });
    mockIsSameOrigin.mockReturnValue(true);
  });

  it('rejects non-numeric bookingId with 404 before calling backend', async () => {
    const res = await proxyGetBookingInvoice(new Request('http://localhost/api/invoice'), 'abc');
    expect(res.status).toBe(404);
    expect(mockFetchBackend).not.toHaveBeenCalled();
  });

  it('returns 401 when refresh cookie is absent', async () => {
    mockCookiesGet.mockReturnValue(undefined);
    const res = await proxyGetBookingInvoice(new Request('http://localhost/api/invoice'), '42');
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.errorCode).toBe('UNAUTHENTICATED');
  });

  it('proxies GET invoice JSON cleanly with Traveler bearer token', async () => {
    mockFetchBackend
      .mockResolvedValueOnce(refreshSuccessResponse())
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ invoiceNumber: 'INV-BK-001', bookingId: 42 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

    const res = await proxyGetBookingInvoice(new Request('http://localhost/api/invoice'), '42');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.invoiceNumber).toBe('INV-BK-001');
  });

  it('streams PDF binary and preserves Content-Disposition header', async () => {
    mockFetchBackend
      .mockResolvedValueOnce(refreshSuccessResponse())
      .mockResolvedValueOnce(
        new Response(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]), {
          status: 200,
          headers: {
            'content-type': 'application/pdf',
            'content-disposition': 'attachment; filename="TripMate-Invoice-INV-BK-001.pdf"',
          },
        }),
      );

    const res = await proxyDownloadBookingInvoicePdf(new Request('http://localhost/api/pdf'), '42');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/pdf');
    expect(res.headers.get('content-disposition')).toContain('TripMate-Invoice-INV-BK-001.pdf');
    expect(res.headers.get('cache-control')).toBe('private, no-store');
  });

  it('blocks cross-origin POST resend with 403 and propagates 429 cooldown with Retry-After', async () => {
    mockIsSameOrigin.mockReturnValueOnce(false);
    const blocked = await proxyResendBookingInvoiceEmail(
      new Request('http://localhost/api/email', { method: 'POST' }),
      '42',
    );
    expect(blocked.status).toBe(403);

    mockIsSameOrigin.mockReturnValueOnce(true);
    mockFetchBackend
      .mockResolvedValueOnce(refreshSuccessResponse())
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ errorCode: 'invoice.email_cooldown', retryAfterSeconds: 42 }),
          { status: 429, headers: { 'Content-Type': 'application/problem+json' } },
        ),
      );

    const throttled = await proxyResendBookingInvoiceEmail(
      new Request('http://localhost/api/email', { method: 'POST' }),
      '42',
    );
    expect(throttled.status).toBe(429);
    expect(throttled.headers.get('retry-after')).toBe('42');
    const body = await throttled.json();
    expect(body.errorCode).toBe('invoice.email_cooldown');
    expect(body.retryAfterSeconds).toBe(42);
  });
});
