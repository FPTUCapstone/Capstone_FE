/** TM-246 (BR-216, BR-217): shape of GET /api/v1/operator/direct-refunds/overdue-summary. */
export interface OverdueRefundSummary {
  unsettledCount: number;
  unsettledAmountVnd: number;
  newBookingsSuspended: boolean;
  countedTowardLock: number;
  lockThreshold: number;
  lockWindowDays: number;
  nextTransferDeadlineAtUtc: string | null;
}

export async function getOverdueRefundSummary(signal?: AbortSignal): Promise<OverdueRefundSummary> {
  const response = await fetch('/api/v1/operator/direct-refunds/overdue-summary', {
    cache: 'no-store',
    credentials: 'same-origin',
    signal,
  });
  const data = (await response.json().catch(() => null)) as Partial<OverdueRefundSummary> | null;
  if (!response.ok || !data || typeof data.newBookingsSuspended !== 'boolean') {
    throw new Error(`overdue-summary ${response.status}`);
  }
  return data as OverdueRefundSummary;
}
