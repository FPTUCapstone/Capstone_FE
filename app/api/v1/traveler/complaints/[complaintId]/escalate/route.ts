import 'server-only';
import { cookies } from 'next/headers';
import { isSameOriginRequest } from '@/lib/server/adminSession';
import { fetchBackend } from '@/lib/server/backend';

const noStore = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
const fail = (status: number, errorCode: string) => Response.json({ errorCode }, { status, headers: noStore });
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const unwrap = (value: unknown) => record(value) && 'data' in value ? value.data : value;

export async function POST(request: Request, context: { params: Promise<{ complaintId: string }> }): Promise<Response> {
  const { complaintId } = await context.params;
  if (!/^[1-9]\d*$/.test(complaintId)) return fail(404, 'complaint.not_found');
  if (!isSameOriginRequest(request)) return fail(403, 'complaint.forbidden');
  const refresh = (await cookies()).get('tripmate_refresh')?.value;
  if (!refresh) return fail(401, 'complaint.unauthorized');
  const payload: unknown = await request.json().catch(() => null);
  const reason = record(payload) && typeof payload.reason === 'string' ? payload.reason.trim() : '';
  if (!reason || reason.length > 1000) return fail(400, 'complaint.invalid_escalation_reason');
  try {
    const auth = await fetchBackend('/api/v1/auth/web/refresh', {
      method: 'POST',
      headers: { Cookie: `tripmate_refresh=${encodeURIComponent(refresh)}` },
      signal: request.signal,
    });
    const session = unwrap(await auth.json().catch(() => null));
    if (!auth.ok || !record(session) || typeof session.accessToken !== 'string') return fail(401, 'complaint.unauthorized');
    if (session.role !== 'Traveler') return fail(403, 'complaint.forbidden');

    const upstream = await fetchBackend(`/api/v1/traveler/complaints/${encodeURIComponent(complaintId)}/escalate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ reason }),
      signal: request.signal,
    });
    const body = unwrap(await upstream.json().catch(() => null));
    if (!upstream.ok) {
      const code = record(body) && typeof body.errorCode === 'string' ? body.errorCode : 'complaint.escalation_not_eligible';
      return fail([400, 401, 403, 404, 409, 422, 429].includes(upstream.status) ? upstream.status : 503, code);
    }
    return Response.json(body, { headers: noStore });
  } catch {
    return fail(503, 'complaint.storage_unavailable');
  }
}
