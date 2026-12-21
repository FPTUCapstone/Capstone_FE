import 'server-only';

import { cookies } from 'next/headers';
import { ADMIN_ACCESS_TOKEN_COOKIE, isSameOriginRequest, verifyAdminSessionFromCookies } from '@/lib/server/adminSession';
import { fetchBackend } from '@/lib/server/backend';
import { BANK_TRANSFER_REFERENCE_MAX_LENGTH, CANCELLATION_REASON_MAX_LENGTH, REFUND_REFERENCE_MAX_LENGTH } from '../types';

const PROVIDER_PATH = '/api/v1/provider/service-booking-requests';
const PROVIDER_STATEMENTS_PATH = '/api/v1/provider/commission-statements';
const STAFF_RECONCILIATION_PATH = '/api/v1/admin/commercial-settlements/reconciliation';
const SAFE_CODES = new Set(['MSG01', 'MSG05', 'MSG34', 'MSG123', 'MSG126', 'MSG127', 'MSG133', 'MSG143', 'MSG172', 'MSG202', 'MSG207', 'MSG208', 'MSG209', 'MSG210', 'auth.password_change_required', 'MSG_PHONE_DUP', 'ServiceProviderRequest.Forbidden', 'ServiceProviderRequest.NotFound', 'ServiceProviderRequest.InvalidInput', 'ServiceProviderRequest.InvalidState', 'ServiceProviderRequest.VersionConflict', 'ServiceProviderRequest.IdempotencyMismatch', 'CommissionStatement.Forbidden', 'CommissionStatement.NotFound', 'CommissionStatement.InvalidInput', 'CommissionStatement.InvalidState', 'CommissionStatement.MissingBankReference', 'CommissionStatement.AlreadyPaid', 'CommissionStatement.SystemError', 'ProviderService.Forbidden', 'ProviderService.NotFound', 'ProviderService.InvalidInput', 'ProviderService.CategoryNotSupported', 'ProviderService.InvalidPhoto', 'ProviderService.PhotoStorageUnavailable']);
const QUERY_KEYS = ['status', 'requestedDateFrom', 'requestedDateTo', 'keyword', 'pageNumber', 'pageSize'];
const STATEMENT_QUERY_KEYS = ['status', 'period', 'keyword', 'pageNumber', 'pageSize'];
const RECONCILIATION_QUERY_KEYS = ['providerId', 'status', 'period', 'keyword', 'pageNumber', 'pageSize'];
const RECEIPT_AMOUNT_MISMATCH = 'CommissionStatement.ReceiptAmountMismatch';
SAFE_CODES.add(RECEIPT_AMOUNT_MISMATCH);
SAFE_CODES.add('CommissionStatement.BankReferenceAlreadyUsed');
// TM-231: payment, refund and offer errors the provider screens explain in Vietnamese.
for (const code of ['ServiceBooking.ChannelNotReady', 'ServiceBooking.PaymentWindowTooShort', 'ServiceBooking.RefundNotPending', 'ServiceBooking.AmountTooSmall', 'ServiceOffer.ServiceMismatch', 'ServiceOffer.NotOpen', 'ServiceOffer.Expired']) SAFE_CODES.add(code);
type ProviderOperation = 'decision' | 'outcome' | 'cancel' | 'refund-confirmation';

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

function failure(status: number, body?: unknown): Response {
  const source = body && typeof body === 'object' ? body as Record<string, unknown> : {};
  const code = typeof source.errorCode === 'string' && SAFE_CODES.has(source.errorCode) ? source.errorCode : 'MSG127';
  const title = typeof source.title === 'string' && source.title.trim() && status < 500 ? source.title.trim() : undefined;
  return json(
    {
      errorCode: status === 401 || status === 403 ? 'MSG126' : code,
      ...(title ? { title } : {}),
    },
    status
  );
}

export async function providerServerContext() {
  const refresh = (await cookies()).get('tripmate_refresh')?.value;
  if (!refresh) return null;
  const response = await fetchBackend('/api/v1/auth/web/refresh', {
    method: 'POST', headers: { Cookie: `tripmate_refresh=${encodeURIComponent(refresh)}` },
  });
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw new Error('PROVIDER_SESSION_UNAVAILABLE');
  const envelope = await response.json().catch(() => null);
  const data = envelope?.data;
  if (envelope?.success !== true || !data || (data.mustChangePassword !== undefined && typeof data.mustChangePassword !== 'boolean') || data.status !== 'Active' || typeof data.accessToken !== 'string' || !data.accessToken) {
    throw new Error('PROVIDER_SESSION_UNAVAILABLE');
  }
  return {
    role: data.role as string,
    mustChangePassword: data.mustChangePassword === true,
    token: data.accessToken as string,
    fullName: typeof data.fullName === 'string' && data.fullName.trim() ? data.fullName.trim() : undefined,
    email: typeof data.email === 'string' && data.email.trim() ? data.email.trim() : undefined,
  };
}

async function readBody(request: Request): Promise<Record<string, unknown> | Response> {
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return failure(415);
  if (!request.body) return failure(400);
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 32_768) {
        await reader.cancel();
        return failure(413);
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
  } finally { reader.releaseLock(); }
  try {
    const value: unknown = JSON.parse(text);
    return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : failure(400);
  } catch { return failure(400); }
}

function boundedText(value: unknown, max: number): value is string {
  return typeof value === 'string' && !!value.trim() && value.trim().length <= max;
}

function validateMutation(body: Record<string, unknown>, operation: ProviderOperation): boolean {
  if (typeof body.rowVersion !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(body.rowVersion)) return false;
  if (operation === 'decision') {
    return body.decision === 'Confirmed' || (body.decision === 'Rejected' && typeof body.reason === 'string' && !!body.reason.trim());
  }
  if (operation === 'cancel') return boundedText(body.reason, CANCELLATION_REASON_MAX_LENGTH);
  if (operation === 'refund-confirmation') return boundedText(body.reference, REFUND_REFERENCE_MAX_LENGTH);
  // TM-231 SB-11: a prepaid booking is billed on its price, so the amount may be omitted. The backend asks for it
  // (400) on a pay-at-venue booking; an amount that is present must be a positive number.
  if (body.outcome === 'NoShow') return true;
  if (body.outcome !== 'Completed') return false;
  return !('actualAmount' in body) || (typeof body.actualAmount === 'number' && Number.isFinite(body.actualAmount) && body.actualAmount > 0);
}

export async function proxyProviderAvailability(request: Request, serviceId?: string, startsAt?: string): Promise<Response> {
  const publishing = startsAt !== undefined;
  const utcTimestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;
  if (serviceId !== undefined && !/^[1-9]\d{0,18}$/.test(serviceId)) return failure(400);
  if (publishing && (!serviceId || !isSameOriginRequest(request))) return failure(403);
  if (publishing && !utcTimestamp.test(startsAt)) return failure(400);
  try {
    const session = await providerServerContext();
    if (!session) return failure(401);
    if (session.role !== 'ServiceProvider' || session.mustChangePassword) return failure(403);
    const headers: Record<string, string> = { Authorization: `Bearer ${session.token}` };
    const base = '/api/v1/provider/commercial-services';
    let path = serviceId ? `${base}/${serviceId}/availability` : base;
    let body: string | undefined;
    if (publishing) {
      const input = await readBody(request);
      if (input instanceof Response) return input;
      if (!Number.isSafeInteger(input.quantity) || (input.quantity as number) < 0 || (input.quantity as number) > 2147483647) return failure(400);
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify({ quantity: input.quantity });
      path += `/${encodeURIComponent(startsAt)}`;
    } else if (serviceId) {
      const incoming = new URL(request.url).searchParams;
      const query = new URLSearchParams();
      for (const key of ['from', 'to']) {
        const value = incoming.get(key);
        if (value === null) continue;
        if (!utcTimestamp.test(value)) return failure(400);
        query.set(key, value);
      }
      if (query.size) path += `?${query}`;
    }
    const response = await fetchBackend(path, { method: publishing ? 'PUT' : 'GET', headers, body, signal: request.signal });
    if (!response.ok) return failure(response.status);
    return json(await response.json(), response.status);
  } catch {
    return failure(503);
  }
}

export async function proxyProviderProfile(request: Request): Promise<Response> {
  if (request.method !== 'GET') return failure(405);
  try {
    const session = await providerServerContext();
    if (!session) return failure(401);
    if (session.role !== 'ServiceProvider' || session.mustChangePassword) return failure(403);
    const response = await fetchBackend('/api/v1/provider/profile', {
      method: 'GET',
      headers: { Authorization: `Bearer ${session.token}` },
      signal: request.signal,
    });
    const result: unknown = await response.json().catch(() => null);
    if (!response.ok) return failure(response.status, result);
    return json(result, response.status);
  } catch {
    return failure(503);
  }
}

/** TM-231 S2: the payment policy of one owned service. Only PayAtVenue and Full can be chosen (the deposit is retired). */
export async function proxyProviderPaymentPolicy(request: Request, serviceId: string): Promise<Response> {
  if (!/^[1-9]\d{0,18}$/.test(serviceId)) return failure(400);
  if (request.method !== 'GET' && request.method !== 'PUT') return failure(405);
  if (request.method === 'PUT' && !isSameOriginRequest(request)) return failure(403);
  try {
    const session = await providerServerContext();
    if (!session) return failure(401);
    if (session.role !== 'ServiceProvider' || session.mustChangePassword) return failure(403);
    const headers: Record<string, string> = { Authorization: `Bearer ${session.token}` };
    let body: string | undefined;
    if (request.method === 'PUT') {
      const input = await readBody(request);
      if (input instanceof Response) return input;
      if (input.paymentPolicy !== 'PayAtVenue' && input.paymentPolicy !== 'Full') return failure(400, { errorCode: 'MSG143' });
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify({ paymentPolicy: input.paymentPolicy });
    }
    const response = await fetchBackend(`/api/v1/provider/commercial-services/${serviceId}/payment-policy`, {
      method: request.method, headers, body, signal: request.signal,
    });
    const result: unknown = await response.json().catch(() => null);
    if (!response.ok) return failure(response.status, result);
    return result && typeof result === 'object' ? json({ success: true, data: 'data' in result ? result.data : result }, response.status) : failure(502);
  } catch { return failure(503); }
}

export async function proxyProviderManagedServices(
  request: Request,
  serviceId?: string,
  listManaged = false
): Promise<Response> {
  if (serviceId !== undefined && !/^[1-9]\d{0,18}$/.test(serviceId)) return failure(400);
  const method = request.method;
  const expected = listManaged ? 'GET' : serviceId ? 'PUT' : 'POST';
  if (method !== expected) return failure(405);
  if (method !== 'GET' && !isSameOriginRequest(request)) return failure(403);
  try {
    const session = await providerServerContext();
    if (!session) return failure(401);
    if (session.role !== 'ServiceProvider' || session.mustChangePassword) return failure(403);

    const headers: Record<string, string> = { Authorization: `Bearer ${session.token}` };
    const base = '/api/v1/provider/commercial-services';
    const path = listManaged ? `${base}/manage` : serviceId ? `${base}/${serviceId}` : base;
    let body: string | undefined;

    if (method !== 'GET') {
      const input = await readBody(request);
      if (input instanceof Response) return input;
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(input);
    }

    const response = await fetchBackend(path, {
      method,
      headers,
      body,
      signal: request.signal,
    });
    const result: unknown = await response.json().catch(() => null);
    if (!response.ok) return failure(response.status, result);
    return json(result, response.status);
  } catch {
    return failure(503);
  }
}

const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export async function proxyProviderServiceCoverImage(request: Request, serviceId: string): Promise<Response> {
  if (!/^[1-9]\d{0,18}$/.test(serviceId)) return failure(400);
  if (request.method !== 'POST') return failure(405);
  if (!isSameOriginRequest(request)) return failure(403);
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('multipart/form-data')) {
    return failure(415, {
      errorCode: 'ProviderService.InvalidPhoto',
      title: 'Định dạng yêu cầu tải ảnh không hợp lệ.',
    });
  }
  try {
    const session = await providerServerContext();
    if (!session) return failure(401);
    if (session.role !== 'ServiceProvider' || session.mustChangePassword) return failure(403);

    const incomingForm = await request.formData();
    const file = incomingForm.get('file');
    if (
      !(file instanceof File) ||
      file.size <= 0 ||
      file.size > 5 * 1024 * 1024 ||
      (file.type && !ALLOWED_IMAGE_MIME_TYPES.has(file.type.toLowerCase()))
    ) {
      return failure(400, {
        errorCode: 'ProviderService.InvalidPhoto',
        title: 'Vui lòng tải ảnh JPG, PNG hoặc WebP dung lượng tối đa 5 MB.',
      });
    }

    const outbound = new FormData();
    outbound.append('file', file, file.name);
    const response = await fetchBackend(`/api/v1/provider/commercial-services/${serviceId}/cover-image`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.token}` },
      body: outbound,
      signal: request.signal,
    });
    const result: unknown = await response.json().catch(() => null);
    if (!response.ok) return failure(response.status, result);
    return json(result, response.status);
  } catch {
    return failure(503);
  }
}

export async function proxyProviderWorkflow(request: Request, id?: string, operation?: ProviderOperation): Promise<Response> {
  if (id !== undefined && !/^[1-9]\d{0,18}$/.test(id)) return failure(400);
  if (request.method !== (operation ? 'POST' : 'GET')) return failure(405);
  if (operation && !isSameOriginRequest(request)) return failure(403);
  const key = request.headers.get('idempotency-key');
  if (operation && (!key || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key))) return failure(400);
  try {
    const auth = await providerServerContext();
    if (!auth) return failure(401);
    if (auth.role !== 'ServiceProvider' || auth.mustChangePassword) return failure(403);
    const headers: Record<string, string> = { Authorization: `Bearer ${auth.token}` };
    let path = id ? `${PROVIDER_PATH}/${id}` : PROVIDER_PATH;
    let payload: string | undefined;
    if (operation) {
      const body = await readBody(request);
      if (body instanceof Response) return body;
      if (!validateMutation(body, operation)) return failure(400, { errorCode: operation === 'decision' ? 'MSG123' : 'MSG143' });
      const dto = operation === 'decision'
        ? { decision: body.decision, rowVersion: body.rowVersion, ...(body.decision === 'Rejected' ? { reason: (body.reason as string).trim() } : {}),
            ...(body.decision === 'Rejected' && typeof body.suggestedStartsAt === 'string' && !Number.isNaN(Date.parse(body.suggestedStartsAt))
              ? { suggestedStartsAt: new Date(body.suggestedStartsAt).toISOString() } : {}) }
        : operation === 'cancel'
          ? { reason: (body.reason as string).trim(), rowVersion: body.rowVersion }
          : operation === 'refund-confirmation'
            ? { reference: (body.reference as string).trim(), rowVersion: body.rowVersion }
            : { outcome: body.outcome, rowVersion: body.rowVersion, ...(body.outcome === 'Completed' && 'actualAmount' in body ? { actualAmount: body.actualAmount } : {}) };
      payload = JSON.stringify(dto);
      path += `/${operation}`;
      headers['Content-Type'] = 'application/json';
      headers['Idempotency-Key'] = key!;
    } else if (!id) {
      const incoming = new URL(request.url).searchParams;
      const query = new URLSearchParams();
      for (const name of QUERY_KEYS) {
        const value = incoming.get(name);
        if (value) query.set(name, value);
      }
      if (query.size) path += `?${query}`;
    }
    const response = await fetchBackend(path, { method: request.method, headers, body: payload, signal: request.signal });
    const result: unknown = await response.json().catch(() => null);
    if (!response.ok) return failure(response.status, result);
    return result && typeof result === 'object' ? json({ success: true, data: 'data' in result ? result.data : result }, response.status) : failure(502);
  } catch { return failure(503); }
}

export async function proxyProvisionAccount(request: Request, kind: 'staff' | 'provider' | 'pois'): Promise<Response> {
  if (request.method !== (kind === 'pois' ? 'GET' : 'POST')) return failure(405);
  if (kind !== 'pois' && !isSameOriginRequest(request)) return failure(403);
  try {
    const store = await cookies();
    const session = verifyAdminSessionFromCookies(store);
    if (!session) return failure(401);
    if (session.role !== (kind === 'staff' ? 'Administrator' : 'Staff') || session.mustChangePassword) return failure(403);
    const token = store.get(ADMIN_ACCESS_TOKEN_COOKIE)?.value;
    if (!token) return failure(401);
    let payload: string | undefined;
    if (kind !== 'pois') {
      const body = await readBody(request);
      if (body instanceof Response) return body;
      const { fullName, email, phoneNumber, businessName, category, linkedPoiIds } = body;
      if (![fullName, email, phoneNumber].every(value => typeof value === 'string' && !!value.trim())) return failure(400, { errorCode: 'MSG01' });
      if (!/^\S+@\S+\.\S+$/.test(email as string)) return failure(400, { errorCode: 'MSG143' });
      if (kind === 'provider' && (typeof businessName !== 'string' || !businessName.trim() || !['Hotel', 'VehicleRental', 'Restaurant'].includes(category as string) || !Array.isArray(linkedPoiIds) || !linkedPoiIds.length || !linkedPoiIds.every(id => Number.isSafeInteger(id) && id > 0))) return failure(400, { errorCode: 'MSG34' });
      payload = JSON.stringify({ fullName, email, phoneNumber, ...(kind === 'provider' ? { businessName, category: category === 'VehicleRental' ? 'Vehicle Rental' : category, linkedPoiIds } : {}) });
    }
    let path = kind === 'staff' ? '/api/v1/admin/staff-accounts' : `/api/v1/admin/service-provider-accounts${kind === 'pois' ? '/available-pois' : ''}`;
    if (kind === 'pois') {
      const rawCategory = new URL(request.url).searchParams.get('category');
      if (rawCategory) {
        const mapped =
          rawCategory === 'VehicleRental' || rawCategory === 'Vehicle Rental' || rawCategory === 'Vehicle'
            ? 'Vehicle Rental'
            : rawCategory === 'Hotel' || rawCategory === 'Restaurant'
            ? rawCategory
            : null;
        if (!mapped) return failure(400, { errorCode: 'MSG143' });
        path += `?category=${encodeURIComponent(mapped)}`;
      }
    }
    const response = await fetchBackend(path, {
      method: request.method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: payload, signal: request.signal,
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) return failure(response.status, result);
    if (!result || typeof result !== 'object') return failure(502);
    if (kind === 'pois') return json({ success: true, data: result.data ?? result }, response.status);
    // Explicit projection ensures provisioning credentials never reach the browser.
    const data = result.data ?? result;
    return json({ success: true, data: {
      userId: data.userId, email: data.email, fullName: data.fullName, role: data.role,
      status: data.status, mustChangePassword: data.mustChangePassword, phoneNumber: data.phoneNumber,
      serviceProviderId: data.serviceProviderId, linkedPoiIds: data.linkedPoiIds, emailDeliveryStatus: data.emailDeliveryStatus,
    } }, response.status);
  } catch { return failure(503); }
}

export async function proxyProviderStatements(
  request: Request,
  id?: string,
  action?: 'report-payment'
): Promise<Response> {
  if (id !== undefined && !/^[1-9]\d{0,18}$/.test(id)) return failure(400);
  if (request.method !== (action ? 'POST' : 'GET')) return failure(405);
  if (action && !isSameOriginRequest(request)) return failure(403);

  try {
    const auth = await providerServerContext();
    if (!auth) return failure(401);
    if (auth.role !== 'ServiceProvider' || auth.mustChangePassword) return failure(403);

    const headers: Record<string, string> = { Authorization: `Bearer ${auth.token}` };
    let path = id ? `${PROVIDER_STATEMENTS_PATH}/${id}` : PROVIDER_STATEMENTS_PATH;
    let payload: string | undefined;

    if (action === 'report-payment') {
      const body = await readBody(request);
      if (body instanceof Response) return body;
      if (typeof body.bankTransferReference !== 'string' || !body.bankTransferReference.trim()) {
        return failure(400, { errorCode: 'MSG172' });
      }
      payload = JSON.stringify({ bankTransferReference: body.bankTransferReference.trim() });
      path += '/report-payment';
      headers['Content-Type'] = 'application/json';
      const key = request.headers.get('idempotency-key');
      if (key) headers['Idempotency-Key'] = key;
    } else if (!id) {
      const incoming = new URL(request.url).searchParams;
      const query = new URLSearchParams();
      for (const name of STATEMENT_QUERY_KEYS) {
        const value = incoming.get(name);
        if (value) query.set(name, value);
      }
      if (query.size) path += `?${query}`;
    }

    const response = await fetchBackend(path, {
      method: request.method,
      headers,
      body: payload,
      signal: request.signal,
    });
    const result: unknown = await response.json().catch(() => null);
    if (!response.ok) return failure(response.status, result);
    return result && typeof result === 'object'
      ? json({ success: true, data: 'data' in result ? result.data : result }, response.status)
      : failure(502);
  } catch {
    return failure(503);
  }
}

/** TM-231 S6: Staff read the service-booking refunds still owed by providers (read only, Staff only like the backend). */
export async function reviewStaffRefund(request: Request): Promise<Response> {
  if (request.method !== 'POST' || !isSameOriginRequest(request)) return failure(403);
  try {
    const store = await cookies();
    const session = verifyAdminSessionFromCookies(store);
    const token = store.get(ADMIN_ACCESS_TOKEN_COOKIE)?.value;
    if (!session || !token) return failure(401);
    if (session.role !== 'Staff' || session.mustChangePassword) return failure(403);
    const body = await request.json().catch(() => null);
    if (!Number.isSafeInteger(body?.id) || body.id < 1 || !['verified', 'retry'].includes(body.decision)
        || !boundedText(body.evidence, 300) || !boundedText(body.version, 64)) return failure(400);
    const { version, evidence, decision } = body;
    const response = await fetchBackend('/api/v1/admin/service-bookings/refunds/' + body.id + '/review', {
      method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ version, evidence, decision }), signal: request.signal,
    });
    return response.ok ? json({ success: true, data: true }, 200) : failure(response.status);
  } catch { return failure(503); }
}

export async function proxyStaffServiceRefunds(request: Request): Promise<Response> {
  if (request.method !== 'GET') return failure(405);
  const incoming = new URL(request.url).searchParams;
  const query = new URLSearchParams();
  const bounded = (name: string, min: number, max: number) => {
    const value = incoming.get(name);
    if (value === null) return true;
    if (!/^\d{1,7}$/.test(value) || Number(value) < min || Number(value) > max) return false;
    query.set(name, String(Number(value)));
    return true;
  };
  if (!bounded('olderThanDays', 0, 365) || !bounded('pageNumber', 1, 1_000_000) || !bounded('pageSize', 1, 100)) return failure(400);
  try {
    const store = await cookies();
    const session = verifyAdminSessionFromCookies(store);
    if (!session) return failure(401);
    if (session.role !== 'Staff' || session.mustChangePassword) return failure(403);
    const token = store.get(ADMIN_ACCESS_TOKEN_COOKIE)?.value;
    if (!token) return failure(401);
    const response = await fetchBackend(`/api/v1/admin/service-bookings/refunds${query.size ? `?${query}` : ''}`, {
      method: 'GET', headers: { Authorization: `Bearer ${token}` }, signal: request.signal,
    });
    const result: unknown = await response.json().catch(() => null);
    if (!response.ok) return failure(response.status, result);
    return result && typeof result === 'object' ? json({ success: true, data: result }, response.status) : failure(502);
  } catch { return failure(503); }
}

export async function proxyStaffReconciliation(
  request: Request,
  id?: string,
  action?: 'reconcile' | 'generate' | 'process-overdue'
): Promise<Response> {
  if (id !== undefined && !/^[1-9]\d{0,18}$/.test(id)) return failure(400);
  if (request.method !== (action ? 'POST' : 'GET')) return failure(405);
  if (action && !isSameOriginRequest(request)) return failure(403);

  try {
    const store = await cookies();
    const session = verifyAdminSessionFromCookies(store);
    if (!session) return failure(401);
    const staffOnly = !action || action === 'reconcile';
    if (session.mustChangePassword || (session.role !== 'Staff' && (staffOnly || session.role !== 'Administrator'))) {
      return failure(403);
    }
    const token = store.get(ADMIN_ACCESS_TOKEN_COOKIE)?.value;
    if (!token) return failure(401);

    const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
    let path = id ? `${STAFF_RECONCILIATION_PATH}/${id}` : STAFF_RECONCILIATION_PATH;
    let payload: string | undefined;

    if (action === 'reconcile') {
      const body = await readBody(request);
      if (body instanceof Response) return body;
      const reference = body.bankTransferReference;
      if (typeof reference !== 'string' || !reference.trim()
        || reference.trim().length > BANK_TRANSFER_REFERENCE_MAX_LENGTH) {
        return failure(400, { errorCode: 'CommissionStatement.MissingBankReference' });
      }
      const receivedAmountVnd = body.receivedAmountVnd;
      if (typeof receivedAmountVnd !== 'number' || !Number.isSafeInteger(receivedAmountVnd) || receivedAmountVnd <= 0) {
        return failure(400, { errorCode: RECEIPT_AMOUNT_MISMATCH });
      }
      path += '/reconcile';
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify({
        notes: typeof body.notes === 'string' ? body.notes.trim() : null,
        bankTransferReference: reference.trim(),
        receivedAmountVnd,
      });
    } else if (action === 'generate') {
      path += '/generate';
      if (request.headers.get('content-type')?.includes('application/json')) {
        const body = await readBody(request);
        if (!(body instanceof Response)) {
          headers['Content-Type'] = 'application/json';
          payload = JSON.stringify(body);
        }
      }
    } else if (action === 'process-overdue') {
      path += '/process-overdue';
    } else if (!id) {
      const incoming = new URL(request.url).searchParams;
      const query = new URLSearchParams();
      for (const name of RECONCILIATION_QUERY_KEYS) {
        const value = incoming.get(name);
        if (value) query.set(name, value);
      }
      if (query.size) path += `?${query}`;
    }

    const response = await fetchBackend(path, {
      method: request.method,
      headers,
      body: payload,
      signal: request.signal,
    });
    const result: unknown = await response.json().catch(() => null);
    if (!response.ok) return failure(response.status, result);
    return result && typeof result === 'object'
      ? json({ success: true, data: 'data' in result ? result.data : result }, response.status)
      : failure(502);
  } catch {
    return failure(503);
  }
}

const LINE_KINDS = ['item', 'surcharge', 'discount', 'damage'];

/** Bill lines as sent by the service record form; null when any line is malformed. The backend re-totals them. */
function billLines(value: unknown): { name: string; kind: string; quantity: number; unitPrice: number }[] | null {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > 50) return null;
  const lines = value.map((line) => line && typeof line === 'object' ? line as Record<string, unknown> : {});
  return lines.every((line) => boundedText(line.name, 120) && typeof line.kind === 'string' && LINE_KINDS.includes(line.kind)
    && typeof line.quantity === 'number' && Number.isFinite(line.quantity) && line.quantity > 0
    && typeof line.unitPrice === 'number' && Number.isFinite(line.unitPrice) && line.unitPrice >= 0)
    ? lines.map((line) => ({ name: (line.name as string).trim(), kind: line.kind as string, quantity: line.quantity as number,
      unitPrice: line.unitPrice as number }))
    : null;
}

/**
 * Provider change requests of a booking: read, propose (time, end, count, service, own price) and answer. The body is
 * reduced to the known fields; the backend checks capacity, ownership and the row version.
 */
export async function serviceChanges(request: Request, id: string, changeId?: string): Promise<Response> {
  if (!/^[1-9][0-9]{0,18}$/.test(id) || (changeId !== undefined && !/^[1-9][0-9]{0,4}$/.test(changeId))) return failure(400);
  if (request.method !== 'GET' && request.method !== 'POST') return failure(405);
  if (request.method === 'POST' && !isSameOriginRequest(request)) return failure(403);
  if (request.method === 'GET' && changeId) return failure(405);
  try {
    const session = await providerServerContext();
    if (!session) return failure(401);
    if (session.role !== 'ServiceProvider' || session.mustChangePassword) return failure(403);
    let body: string | undefined;
    if (request.method === 'POST') {
      const data = await request.json().catch(() => null) as Record<string, unknown> | null;
      if (!data || !boundedText(data.version, 64)) return failure(400);
      const note = typeof data.note === 'string' ? data.note.slice(0, 600) : undefined;
      if (changeId) {
        if (!['accept', 'reject', 'withdraw'].includes(String(data.decision))) return failure(400);
        body = JSON.stringify({ version: data.version, decision: data.decision,
          ...(typeof data.reason === 'string' ? { reason: data.reason.slice(0, 600) } : {}) });
      } else {
        const valid = (value: unknown) => typeof value === 'string' && !Number.isNaN(Date.parse(value));
        if (!valid(data.startsAt) || (data.endsAt != null && !valid(data.endsAt)) || !Number.isInteger(data.quantity)
          || (data.quantity as number) < 1 || (data.serviceId != null && !Number.isInteger(data.serviceId))
          || (data.amount != null && (typeof data.amount !== 'number' || !Number.isFinite(data.amount) || data.amount < 0)))
          return failure(400);
        if ((data.expectedPriceAmount != null || data.expectedPriceUnit != null)
          && (typeof data.expectedPriceAmount !== 'number' || !Number.isFinite(data.expectedPriceAmount)
            || data.expectedPriceAmount < 0 || !boundedText(data.expectedPriceUnit, 64))) return failure(400);
        body = JSON.stringify({ version: data.version, startsAt: data.startsAt, endsAt: data.endsAt ?? null,
          expectedPriceAmount: data.expectedPriceAmount, expectedPriceUnit: data.expectedPriceUnit,
          quantity: data.quantity, ...(typeof data.expectedTerms === 'string' ? { expectedTerms: data.expectedTerms } : {}),
          ...(data.guests != null ? { guests: data.guests } : {}), serviceId: data.serviceId ?? null, amount: data.amount ?? null, note });
      }
    }
    const res = await fetchBackend('/api/v1/provider/service-ops/' + id + '/changes' + (changeId ? '/' + changeId : ''), {
      method: request.method, body, headers: { Authorization: 'Bearer ' + session.token, 'Content-Type': 'application/json' },
      signal: request.signal,
    });
    const result: unknown = await res.json().catch(() => null);
    return res.ok ? json({ success: true, data: result }, 200) : failure(res.status, result);
  } catch { return failure(503); }
}

export async function serviceOperations(request: Request, role: 'admin' | 'provider', id?: string): Promise<Response> {
  if (id !== undefined && !/^[1-9][0-9]{0,18}$/.test(id)) return failure(400);
  if (request.method !== 'GET' && request.method !== 'POST') return failure(405);
  if (request.method === 'POST' && (!id || !isSameOriginRequest(request))) return failure(403);
  try {
    let token: string;
    if (role === 'provider') {
      const session = await providerServerContext();
      if (!session) return failure(401);
      if (session.role !== 'ServiceProvider' || session.mustChangePassword) return failure(403);
      token = session.token;
    } else {
      const store = await cookies();
      const session = verifyAdminSessionFromCookies(store);
      token = store.get(ADMIN_ACCESS_TOKEN_COOKIE)?.value ?? '';
      if (!session || !token) return failure(401);
      if (session.role !== 'Staff' || session.mustChangePassword) return failure(403);
    }
    let body: string | undefined;
    if (request.method === 'POST') {
      const data = await request.json().catch(() => null);
      if (!boundedText(data?.version,64) || !boundedText(data.action,32) || typeof data.note !== 'string'
        || data.note.length > 600 || !Number.isFinite(data.amount) || data.amount < 0) return failure(400);
      const lines = billLines(data.lines);
      if (lines === null) return failure(400);
      const { version, action, note, amount } = data;
      body = JSON.stringify({version,action,note,amount,...(lines.length ? { lines } : {})});
    }
    // Staff queue: oldest first, paged, searchable by booking code.
    const query = new URL(request.url).searchParams;
    const page = Number(query.get('page') ?? '1');
    const search = (query.get('q') ?? '').trim().slice(0, 30);
    const suffix = !id && (page > 1 || search)
      ? '?' + new URLSearchParams({ page: String(Number.isInteger(page) && page > 0 ? page : 1), ...(search ? { q: search } : {}) })
      : '';
    const res = await fetchBackend('/api/v1/' + role + '/service-ops' + (id ? '/' + id : '') + suffix, {
      method: request.method, body, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      signal: request.signal,
    });
    return res.ok ? json({ success:true, data:await res.json() },200) : failure(res.status);
  } catch { return failure(503); }
}
