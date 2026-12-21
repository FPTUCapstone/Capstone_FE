import { forward, requireOperatorToken } from '@/features/commission/operator/commissionProxy';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<Response> {
  const session = await requireOperatorToken(request);
  if (!session.ok) return session.response;
  return forward('/api/v1/operator/dashboard/metrics', session.token, {
    method: 'GET',
    signal: request.signal,
  });
}
