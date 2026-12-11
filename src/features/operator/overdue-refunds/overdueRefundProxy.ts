import 'server-only';

import { forward, requireOperatorToken } from '@/features/commission/operator/commissionProxy';

/** GET /api/v1/operator/direct-refunds/overdue-summary (TM-246, BR-216, BR-217). Read-only. */
export async function proxyOperatorOverdueRefundSummary(request: Request): Promise<Response> {
  const session = await requireOperatorToken(request);
  if (!session.ok) return session.response;

  return forward('/api/v1/operator/direct-refunds/overdue-summary', session.token, {
    method: 'GET',
    signal: request.signal,
  });
}
