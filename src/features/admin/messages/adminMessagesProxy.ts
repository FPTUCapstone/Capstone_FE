import 'server-only';

import { cookies } from 'next/headers';
import {
  ADMIN_ACCESS_TOKEN_COOKIE,
  isSameOriginRequest,
  jsonNoStore,
  verifyAdminSessionFromCookies,
} from '@/lib/server/adminSession';
import { fetchBackend } from '@/lib/server/backend';

const MAX_BODY_BYTES = 64 * 1024;
const ALLOWED_QUERY_KEYS = [
  'limit',
  'beforeConversationId',
  'beforeGroupId',
  'beforeMessageId',
  'search',
  'phone',
] as const;

interface AllowedRouteRule {
  pattern: RegExp;
  methods: readonly string[];
}

const ALLOWED_ROUTE_RULES: readonly AllowedRouteRule[] = [
  { pattern: /^direct-conversations$/, methods: ['GET', 'POST'] },
  { pattern: /^direct-conversations\/users$/, methods: ['GET'] },
  { pattern: /^direct-conversations\/[1-9]\d{0,18}\/messages$/, methods: ['GET', 'POST'] },
  { pattern: /^direct-conversations\/[1-9]\d{0,18}\/read$/, methods: ['POST'] },
  { pattern: /^chat-groups$/, methods: ['GET', 'POST'] },
  { pattern: /^chat-groups\/[1-9]\d{0,18}\/messages$/, methods: ['GET', 'POST'] },
  { pattern: /^chat-groups\/[1-9]\d{0,18}\/read$/, methods: ['POST'] },
  { pattern: /^chat-groups\/[1-9]\d{0,18}\/members$/, methods: ['GET', 'POST'] },
  { pattern: /^chat-groups\/[1-9]\d{0,18}\/members\/[1-9]\d{0,18}$/, methods: ['DELETE'] },
  { pattern: /^chat-groups\/[1-9]\d{0,18}\/host$/, methods: ['PUT', 'POST'] },
  { pattern: /^chat-groups\/[1-9]\d{0,18}\/leave$/, methods: ['POST'] },
  { pattern: /^friendships$/, methods: ['GET'] },
  { pattern: /^friendships\/[1-9]\d{0,18}$/, methods: ['PUT'] },
  { pattern: /^messaging\/itinerary-shares\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, methods: ['GET'] },
  { pattern: /^messaging\/location-shares\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, methods: ['GET'] },
];

function isAllowedRoute(relativePath: string, method: string): boolean {
  return ALLOWED_ROUTE_RULES.some(
    (rule) => rule.pattern.test(relativePath) && rule.methods.includes(method),
  );
}

export async function proxyAdminMessages(
  request: Request,
  segments: readonly string[],
): Promise<Response> {
  const method = request.method.toUpperCase();
  const isMutation = method !== 'GET';

  if (isMutation && !isSameOriginRequest(request)) {
    return jsonNoStore({ title: 'Invalid request origin.' }, 403);
  }

  if (
    !Array.isArray(segments) ||
    segments.length === 0 ||
    segments.some((part) => !part || part === '.' || part === '..' || part.includes('/'))
  ) {
    return jsonNoStore({ title: 'Not found.' }, 404);
  }

  const relativePath = segments.join('/');
  if (!isAllowedRoute(relativePath, method)) {
    return jsonNoStore({ title: 'Not found.' }, 404);
  }

  try {
    const store = await cookies();
    const session = verifyAdminSessionFromCookies(store);
    const token = store.get(ADMIN_ACCESS_TOKEN_COOKIE)?.value;
    if (!session || !token) {
      return jsonNoStore({ title: 'Sign-in required.' }, 401);
    }
    if (session.mustChangePassword) {
      return jsonNoStore({ title: 'Password change required.' }, 403);
    }

    const incomingUrl = new URL(request.url);
    const forwardQuery = new URLSearchParams();
    for (const key of ALLOWED_QUERY_KEYS) {
      const value = incomingUrl.searchParams.get(key);
      if (value !== null) {
        forwardQuery.set(key, value);
      }
    }
    const querySuffix = forwardQuery.toString() ? `?${forwardQuery.toString()}` : '';

    let bodyText: string | undefined;
    if (isMutation) {
      const contentLength = request.headers.get('content-length');
      if (contentLength !== null && Number(contentLength) > MAX_BODY_BYTES) {
        return jsonNoStore({ title: 'Payload too large.' }, 413);
      }
      const raw = await request.text();
      if (raw.length > MAX_BODY_BYTES) {
        return jsonNoStore({ title: 'Payload too large.' }, 413);
      }
      if (raw.length > 0) {
        bodyText = raw;
      }
    }

    const response = await fetchBackend(`/api/v1/${relativePath}${querySuffix}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
        ...(bodyText !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(bodyText !== undefined ? { body: bodyText } : {}),
      signal: request.signal,
    });

    if (response.status >= 500) {
      return jsonNoStore({ title: 'Messaging service unavailable.' }, 503);
    }
    if (response.status === 204) {
      return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
    }

    const text = await response.text();
    return new Response(text, {
      status: response.status,
      headers: {
        'Content-Type': response.headers.get('content-type') || 'application/json',
        'Cache-Control': 'no-store, max-age=0',
      },
    });
  } catch {
    return jsonNoStore({ title: 'Messaging service unavailable.' }, 503);
  }
}
