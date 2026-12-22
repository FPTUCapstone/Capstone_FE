import 'server-only';

import { cookies } from 'next/headers';

import {
  ADMIN_ACCESS_TOKEN_COOKIE,
  clearAdminSession,
  isSameOriginRequest,
  jsonNoStore,
  verifyAdminSessionFromCookies,
} from '@/lib/server/adminSession';
import { fetchBackend } from '@/lib/server/backend';

const POSITIVE_INTEGER = /^[1-9]\d{0,18}$/;
const SAFE_ERROR_CODE = /^[a-z0-9._-]{1,100}$/i;
const MAX_BODY_BYTES = 16 * 1024;

type SessionCheck = { ok: true; token: string } | { ok: false; response: Response };

function isValidId(value: string): boolean {
  return POSITIVE_INTEGER.test(value);
}

function safeProblem(value: unknown, fallback: string): { title: string; detail?: string; errorCode?: string } {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return { title: fallback };
  const body = value as Record<string, unknown>;
  const title = typeof body.title === 'string' && body.title.length <= 500 ? body.title : fallback;
  const detail = typeof body.detail === 'string' && body.detail.length <= 500 ? body.detail : undefined;
  const errorCode =
    typeof body.errorCode === 'string' && SAFE_ERROR_CODE.test(body.errorCode) ? body.errorCode : undefined;
  return { title, ...(detail ? { detail } : {}), ...(errorCode ? { errorCode } : {}) };
}

async function requireStaffOrAdmin(): Promise<SessionCheck> {
  const store = await cookies();
  const token = store.get(ADMIN_ACCESS_TOKEN_COOKIE)?.value;
  const session = token ? verifyAdminSessionFromCookies(store) : null;
  if (!token || !session) {
    return { ok: false, response: clearAdminSession(jsonNoStore({ title: 'Vui lòng đăng nhập tài khoản quản trị.' }, 401)) };
  }
  if (session.role !== 'Staff' && session.role !== 'Administrator') {
    return {
      ok: false,
      response: jsonNoStore({ title: 'Cần quyền Nhân viên vận hành hoặc Quản trị viên.' }, 403),
    };
  }
  return { ok: true, token };
}

async function readJsonBody(request: Request): Promise<string | null> {
  const declared = Number(request.headers.get('content-length') ?? 0);
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) return null;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return null;
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
    return JSON.stringify(parsed);
  } catch {
    return null;
  }
}

async function forward(
  backendPath: string,
  token: string,
  init: { method: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: string; signal?: AbortSignal },
): Promise<Response> {
  try {
    const upstream = await fetchBackend(backendPath, {
      method: init.method,
      headers:
        init.body !== undefined
          ? { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json' }
          : { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      body: init.body,
      signal: init.signal,
    });

    if (upstream.status === 401) {
      return clearAdminSession(jsonNoStore({ title: 'Phiên đăng nhập quản trị đã hết hạn.' }, 401));
    }
    if (upstream.status === 403) {
      return jsonNoStore({ title: 'Bạn không có quyền quản lý giá tham chiếu tour.' }, 403);
    }
    if (upstream.status === 204) {
      return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
    }

    const body: unknown = await upstream.json().catch(() => null);
    if (upstream.status >= 500) {
      return jsonNoStore({ title: 'Dịch vụ quản lý giá tham chiếu tạm thời không khả dụng.' }, 503);
    }
    if (body === null) {
      return jsonNoStore({ title: 'Máy chủ không trả về dữ liệu hợp lệ.' }, 503);
    }
    if (upstream.status >= 400) {
      return jsonNoStore(safeProblem(body, 'Không thể xử lý yêu cầu cập nhật giá tham chiếu.'), upstream.status);
    }
    return jsonNoStore(body, upstream.status);
  } catch {
    return jsonNoStore({ title: 'Không thể kết nối máy chủ quản lý giá tham chiếu.' }, 503);
  }
}

export async function proxyAdminListTourMarketPrices(request: Request): Promise<Response> {
  const session = await requireStaffOrAdmin();
  if (!session.ok) return session.response;

  const incoming = new URL(request.url).searchParams;
  const query = new URLSearchParams();
  const keyword = incoming.get('keyword');
  if (keyword && keyword.trim()) query.set('keyword', keyword.trim());
  const onlyMissing = incoming.get('onlyMissing');
  if (onlyMissing === 'true') query.set('onlyMissing', 'true');
  const page = incoming.get('page');
  if (page && POSITIVE_INTEGER.test(page)) query.set('page', page);
  const pageSize = incoming.get('pageSize');
  if (pageSize && POSITIVE_INTEGER.test(pageSize)) query.set('pageSize', pageSize);

  const qs = query.toString();
  return forward(`/api/v1/admin/tours/market-prices${qs ? `?${qs}` : ''}`, session.token, {
    method: 'GET',
    signal: request.signal,
  });
}

export async function proxyAdminGetTourMarketPrices(request: Request, tourId: string): Promise<Response> {
  if (!isValidId(tourId)) return jsonNoStore({ title: 'Mã tour không hợp lệ.' }, 400);
  const session = await requireStaffOrAdmin();
  if (!session.ok) return session.response;

  return forward(`/api/v1/admin/tours/${tourId}/market-prices`, session.token, {
    method: 'GET',
    signal: request.signal,
  });
}

export async function proxyAdminCreateTourMarketPrice(request: Request, tourId: string): Promise<Response> {
  if (!isValidId(tourId)) return jsonNoStore({ title: 'Mã tour không hợp lệ.' }, 400);
  if (!isSameOriginRequest(request)) return jsonNoStore({ title: 'Nguồn yêu cầu không hợp lệ.' }, 403);
  const session = await requireStaffOrAdmin();
  if (!session.ok) return session.response;

  const body = await readJsonBody(request);
  if (!body) return jsonNoStore({ title: 'Dữ liệu gửi lên không hợp lệ.' }, 400);

  return forward(`/api/v1/admin/tours/${tourId}/market-prices`, session.token, {
    method: 'POST',
    body,
    signal: request.signal,
  });
}

export async function proxyAdminUpdateTourMarketPrice(
  request: Request,
  tourId: string,
  referenceId: string,
): Promise<Response> {
  if (!isValidId(tourId) || !isValidId(referenceId)) {
    return jsonNoStore({ title: 'Mã tour hoặc mã nguồn giá không hợp lệ.' }, 400);
  }
  if (!isSameOriginRequest(request)) return jsonNoStore({ title: 'Nguồn yêu cầu không hợp lệ.' }, 403);
  const session = await requireStaffOrAdmin();
  if (!session.ok) return session.response;

  const body = await readJsonBody(request);
  if (!body) return jsonNoStore({ title: 'Dữ liệu gửi lên không hợp lệ.' }, 400);

  return forward(`/api/v1/admin/tours/${tourId}/market-prices/${referenceId}`, session.token, {
    method: 'PUT',
    body,
    signal: request.signal,
  });
}

export async function proxyAdminDeleteTourMarketPrice(
  request: Request,
  tourId: string,
  referenceId: string,
): Promise<Response> {
  if (!isValidId(tourId) || !isValidId(referenceId)) {
    return jsonNoStore({ title: 'Mã tour hoặc mã nguồn giá không hợp lệ.' }, 400);
  }
  if (!isSameOriginRequest(request)) return jsonNoStore({ title: 'Nguồn yêu cầu không hợp lệ.' }, 403);
  const session = await requireStaffOrAdmin();
  if (!session.ok) return session.response;

  return forward(`/api/v1/admin/tours/${tourId}/market-prices/${referenceId}`, session.token, {
    method: 'DELETE',
    signal: request.signal,
  });
}
