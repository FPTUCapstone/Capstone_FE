import 'server-only';

import { forward, requireOperatorToken } from '@/features/commission/operator/commissionProxy';

/** GET /api/v1/operator/payout-settlements/outstanding-debt (TM-246, BR-189). Read-only. */
export async function proxyOperatorOutstandingDebt(request: Request): Promise<Response> {
  const session = await requireOperatorToken(request);
  if (!session.ok) return session.response;

  return forward('/api/v1/operator/payout-settlements/outstanding-debt', session.token, {
    method: 'GET',
    signal: request.signal,
  });
}
