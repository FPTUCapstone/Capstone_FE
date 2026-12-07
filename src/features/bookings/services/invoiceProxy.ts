import 'server-only';

import { cookies } from 'next/headers';

import { isSameOriginRequest } from '@/lib/server/adminSession';
import { fetchBackend } from '@/lib/server/backend';

const REFRESH_COOKIE = 'tripmate_refresh';

const SAFE_ERROR_CODES = new Set([
  'invoice.unauthorized',
  'invoice.forbidden',
  'invoice.not_found',
  'invoice.not_available',
  'invoice.recipient_email_missing',
  'invoice.email_cooldown',
  'invoice.email_delivery_failed',
]);

function validId(value: string): boolean {
  return /^[1-9]\d*$/.test(value);
}

function json(body: unknown, status: number, extraHeaders?: Record<string, string>): Response {
  return Response.json(body, {
    status,
    headers: {
      'Cache-Control': 'no-store, max-age=0',
      ...extraHeaders,
    },
  });
}

function unwrap(payload: unknown): unknown {
  return payload && typeof payload === 'object' && 'data' in payload
    ? (payload as { data: unknown }).data
    : payload;
}

async function travelerToken(signal: AbortSignal): Promise<string | null> {
  const refresh = (await cookies()).get(REFRESH_COOKIE)?.value;
  if (!refresh) return null;

  const response = await fetchBackend('/api/v1/auth/web/refresh', {
    method: 'POST',
    headers: { Cookie: `${REFRESH_COOKIE}=${encodeURIComponent(refresh)}` },
    signal,
  }).catch(() => null);

  if (!response?.ok) return null;
  const payload: unknown = await response.json().catch(() => null);
  const data = unwrap(payload);
  return data &&
    typeof data === 'object' &&
    'accessToken' in data &&
    typeof data.accessToken === 'string' &&
    'role' in data &&
    data.role === 'Traveler'
    ? data.accessToken
    : null;
}

async function upstreamFailure(upstream: Response): Promise<Response> {
  const payload: unknown = await upstream.json().catch(() => null);
  const source =
    payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
  const code = typeof source.errorCode === 'string' ? source.errorCode : null;

  if (code && SAFE_ERROR_CODES.has(code)) {
    const retryAfter =
      typeof source.retryAfterSeconds === 'number' ? source.retryAfterSeconds : undefined;
    const headers =
      retryAfter !== undefined ? { 'Retry-After': String(retryAfter) } : undefined;
    return json(
      retryAfter !== undefined
        ? { errorCode: code, retryAfterSeconds: retryAfter }
        : { errorCode: code },
      upstream.status,
      headers,
    );
  }

  if (upstream.status === 401) return json({ errorCode: 'UNAUTHENTICATED' }, 401);
  if (upstream.status === 403) return json({ errorCode: 'FORBIDDEN' }, 403);
  return json({ errorCode: 'INVOICE_SERVICE_UNAVAILABLE' }, upstream.status >= 500 ? 503 : upstream.status);
}

export async function proxyGetBookingInvoice(
  request: Request,
  bookingId: string,
): Promise<Response> {
  if (!validId(bookingId)) return json({ errorCode: 'invoice.not_found' }, 404);

  try {
    const token = await travelerToken(request.signal);
    if (!token) return json({ errorCode: 'UNAUTHENTICATED' }, 401);

    const upstream = await fetchBackend(
      `/api/v1/traveler/bookings/${encodeURIComponent(bookingId)}/invoice`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
        signal: request.signal,
      },
    );

    if (!upstream.ok) return await upstreamFailure(upstream);
    const data: unknown = await upstream.json().catch(() => null);
    if (!data || typeof data !== 'object') {
      return json({ errorCode: 'INVOICE_INVALID_RESPONSE' }, 502);
    }
    return json(data, 200);
  } catch {
    return json({ errorCode: 'INVOICE_SERVICE_UNAVAILABLE' }, 503);
  }
}

export async function proxyDownloadBookingInvoicePdf(
  request: Request,
  bookingId: string,
): Promise<Response> {
  if (!validId(bookingId)) return json({ errorCode: 'invoice.not_found' }, 404);

  try {
    const token = await travelerToken(request.signal);
    if (!token) return json({ errorCode: 'UNAUTHENTICATED' }, 401);

    const upstream = await fetchBackend(
      `/api/v1/traveler/bookings/${encodeURIComponent(bookingId)}/invoice/pdf`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/pdf',
        },
        signal: request.signal,
      },
    );

    if (!upstream.ok) return await upstreamFailure(upstream);

    const headers = new Headers({ 'Cache-Control': 'private, no-store' });
    for (const name of ['content-type', 'content-disposition', 'content-length']) {
      const value = upstream.headers.get(name);
      if (value) headers.set(name, value);
    }
    if (!headers.has('content-type')) {
      headers.set('content-type', 'application/pdf');
    }

    return new Response(upstream.body, { status: upstream.status, headers });
  } catch {
    return json({ errorCode: 'INVOICE_SERVICE_UNAVAILABLE' }, 503);
  }
}

export async function proxyResendBookingInvoiceEmail(
  request: Request,
  bookingId: string,
): Promise<Response> {
  if (!validId(bookingId)) return json({ errorCode: 'invoice.not_found' }, 404);
  if (!isSameOriginRequest(request)) return json({ errorCode: 'FORBIDDEN' }, 403);

  try {
    const token = await travelerToken(request.signal);
    if (!token) return json({ errorCode: 'UNAUTHENTICATED' }, 401);

    const upstream = await fetchBackend(
      `/api/v1/traveler/bookings/${encodeURIComponent(bookingId)}/invoice/email`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
        signal: request.signal,
      },
    );

    if (!upstream.ok) return await upstreamFailure(upstream);
    const data: unknown = await upstream.json().catch(() => null);
    if (!data || typeof data !== 'object') {
      return json({ errorCode: 'INVOICE_INVALID_RESPONSE' }, 502);
    }
    return json(data, 200);
  } catch {
    return json({ errorCode: 'INVOICE_SERVICE_UNAVAILABLE' }, 503);
  }
}
