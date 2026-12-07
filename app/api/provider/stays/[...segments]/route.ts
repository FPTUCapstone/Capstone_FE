import { fetchBackend } from '@/lib/server/backend';
import { isSameOriginRequest } from '@/lib/server/adminSession';
import { providerServerContext } from '@/features/hotel-service-provider/server/workflowProxy';

type RouteContext = { params: Promise<{ segments: string[] }> };

async function forward(request: Request, { params }: RouteContext) {
  const path = (await params).segments.join('/');
  const method = request.method;
  const isPhotoUpload = method === 'POST' && /^listings\/\d+\/photo$/.test(path);
  const allowed = (method === 'GET' && /^(listings|inquiries(?:\/\d+)?)$/.test(path))
    || (method === 'PUT' && /^listings\/\d+$/.test(path))
    || (method === 'POST' && /^inquiries\/\d+\/reply$/.test(path))
    || isPhotoUpload;
  if (!allowed) return Response.json({}, { status: 404 });
  if (method !== 'GET' && !isSameOriginRequest(request)) return Response.json({}, { status: 403 });

  try {
    const session = await providerServerContext();
    if (session?.role !== 'ServiceProvider' || session.mustChangePassword) return Response.json({}, { status: 401 });

    if (isPhotoUpload) {
      if (!request.headers.get('content-type')?.toLowerCase().startsWith('multipart/form-data')) {
        return Response.json(
          { errorCode: 'Stay.InvalidPhoto', title: 'Định dạng yêu cầu tải ảnh không hợp lệ.' },
          { status: 415, headers: { 'Cache-Control': 'no-store' } }
        );
      }
      const incomingForm = await request.formData();
      const file = incomingForm.get('file');
      const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
      if (
        !(file instanceof File) ||
        file.size <= 0 ||
        file.size > 5 * 1024 * 1024 ||
        (file.type && !allowedTypes.has(file.type.toLowerCase()))
      ) {
        return Response.json(
          {
            errorCode: 'Stay.InvalidPhoto',
            title: 'Vui lòng tải ảnh JPG, PNG hoặc WebP dung lượng tối đa 5 MB.',
          },
          { status: 400, headers: { 'Cache-Control': 'no-store' } }
        );
      }
      const outbound = new FormData();
      outbound.append('file', file, file.name);
      const response = await fetchBackend(`/api/v1/provider/stay-${path}`, {
        method: 'POST',
        body: outbound,
        headers: { Authorization: `Bearer ${session.token}` },
        cache: 'no-store',
      });
      return Response.json(await response.json().catch(() => ({})), {
        status: response.status,
        headers: { 'Cache-Control': 'no-store' },
      });
    }

    const body = method === 'GET' ? undefined : await request.text();
    if (body !== undefined && body.length > 8192) return Response.json({}, { status: 413 });
    const input = new URL(request.url).searchParams;
    const queryParams = new URLSearchParams();
    const beforeId = input.get('beforeId');
    const status = input.get('status');
    if (method === 'GET' && (path === 'inquiries' || path === 'listings')) {
      if (beforeId && /^\d+$/.test(beforeId)) queryParams.set('beforeId', beforeId);
      if (path === 'inquiries' && status !== null) queryParams.set('status', status);
    }
    const query = queryParams.size ? `?${queryParams}` : '';
    const response = await fetchBackend(`/api/v1/provider/stay-${path}${query}`, {
      method,
      body,
      headers: {
        Authorization: `Bearer ${session.token}`,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      cache: 'no-store',
    });
    return Response.json(await response.json().catch(() => ({})), {
      status: response.status,
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch {
    return Response.json({}, { status: 503 });
  }
}

export const GET = forward;
export const PUT = forward;
export const POST = forward;
