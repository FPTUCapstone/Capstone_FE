import 'server-only';
import { cookies } from 'next/headers';
import { fetchBackend } from '@/lib/server/backend';
import { maxPoiPhotoBatchBytes, validatePoiPhotos } from './poi-contract';
import {
  ADMIN_ACCESS_TOKEN_COOKIE,
  clearAdminSession,
  isSameOriginRequest,
  jsonNoStore,
  verifyAdminSessionFromCookies,
} from '@/lib/server/adminSession';

export async function proxyPoi(request: Request, path: '/api/v1/admin/pois' | '/api/v1/admin/pois/catalogue' | '/api/v1/admin/pois/with-photos') {
  if (request.method !== 'GET' && !isSameOriginRequest(request)) return jsonNoStore({ title: 'Request origin is not allowed.' }, 403);
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_ACCESS_TOKEN_COOKIE)?.value;
  if (!token) return jsonNoStore({ title: 'Staff sign-in required.' }, 401);
  if (typeof verifyAdminSessionFromCookies === 'function') {
    const session = verifyAdminSessionFromCookies(cookieStore);
    if (!session) {
      return clearAdminSession(jsonNoStore({ title: 'Staff sign-in required.' }, 401));
    }
    // Create stays Staff-only; the catalogue (categories/tags) is also read by Administrators on the UC-52 edit form.
    const adminMayRead = path === '/api/v1/admin/pois/catalogue' && request.method === 'GET' && session.role === 'Administrator';
    if (session.role !== 'Staff' && !adminMayRead) {
      return jsonNoStore({ title: 'Staff access is required.' }, 403);
    }
  }
  let body: string | FormData | undefined;
  if (request.method === 'POST') {
    const contentType = request.headers.get('content-type')?.toLowerCase();
    if (path.endsWith('/with-photos')) {
      if (!contentType?.startsWith('multipart/form-data;')) return jsonNoStore({ title: 'Multipart content is required.' }, 415);
      if (Number(request.headers.get('content-length')) > maxPoiPhotoBatchBytes + 64 * 1024) {
        return jsonNoStore({ title: 'Request is too large.', errorCode: 'Poi.InvalidPhoto' }, 413);
      }
      try { body = await request.formData(); }
      catch { return jsonNoStore({ title: 'Invalid multipart data.' }, 400); }
      const photos = body.getAll('photos');
      if (photos.some((photo) => typeof photo === 'string') ||
          validatePoiPhotos(photos.filter((photo): photo is File => typeof photo !== 'string'))) {
        return jsonNoStore({ title: 'The selected photos are invalid.', errorCode: 'Poi.InvalidPhoto' }, 400);
      }
    } else {
      if (!contentType?.startsWith('application/json')) return jsonNoStore({ title: 'JSON content is required.' }, 415);
      try { body = JSON.stringify(await request.json()); }
      catch { return jsonNoStore({ title: 'Invalid JSON.' }, 400); }
    }
  }
  try {
    const headers = { Authorization: `Bearer ${token}`, ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }) };
    const init = { method: request.method, headers, body, signal: request.signal };
    const upstream = body instanceof FormData
      ? await fetchBackend(path, init, 90_000)
      : await fetchBackend(path, init);
    if (upstream.status >= 500) return jsonNoStore({ title: 'The POI service is unavailable. The save could not be confirmed.' }, 503);
    if (upstream.status === 401) {
      return clearAdminSession(jsonNoStore({ title: 'Staff sign-in required.' }, 401));
    }
    if (upstream.status === 403) {
      return jsonNoStore({ title: 'Staff access is required.' }, 403);
    }
    const result: unknown = await upstream.json().catch(() => null);
    return jsonNoStore(result ?? { title: 'The POI service returned no data.' }, upstream.status);
  } catch {
    return jsonNoStore({ title: 'The POI service could not be reached. The save could not be confirmed.' }, 503);
  }
}
