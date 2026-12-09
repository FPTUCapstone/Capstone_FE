import 'server-only';

import { cookies } from 'next/headers';

import {
  ADMIN_ACCESS_TOKEN_COOKIE,
  clearAdminSession,
  jsonNoStore,
  verifyAdminSessionFromCookies,
} from '@/lib/server/adminSession';
import { fetchBackend } from '@/lib/server/backend';

export async function proxyAdminAnalytics(request: Request): Promise<Response> {
  const store = await cookies();
  const token = store.get(ADMIN_ACCESS_TOKEN_COOKIE)?.value;
  const session = verifyAdminSessionFromCookies(store);
  if (!token || !session) {
    return clearAdminSession(jsonNoStore({ title: 'Administrator sign-in required.' }, 401));
  }
  if (session.role !== 'Administrator') {
    return jsonNoStore({ title: 'Administrator access required.' }, 403);
  }
  try {
    const upstream = await fetchBackend('/api/v1/admin/statistical-reports/analytics', {
      headers: { Authorization: `Bearer ${token}` },
      signal: request.signal,
    });
    const body: unknown = await upstream.json().catch(() => null);
    if (upstream.status === 401) {
      return clearAdminSession(jsonNoStore({ title: 'Administrator sign-in required.' }, 401));
    }
    if (body === null) {
      return jsonNoStore({ title: 'The analytics service is unavailable.' }, 503);
    }
    return jsonNoStore(body, upstream.status);
  } catch {
    return jsonNoStore({ title: 'The analytics service could not be reached.' }, 503);
  }
}
