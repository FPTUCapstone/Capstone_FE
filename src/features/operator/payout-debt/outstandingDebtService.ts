/** TM-246 (BR-189): shape of GET /api/v1/operator/payout-settlements/outstanding-debt. */
export interface OperatorOutstandingDebt {
  hasOutstandingDebt: boolean;
  outstandingAmountVnd: number;
  oldestIncurredAtUtc: string | null;
  autoLockAtUtc: string | null;
  daysUntilAutoLock: number | null;
}

export async function getOutstandingDebt(signal?: AbortSignal): Promise<OperatorOutstandingDebt> {
  const response = await fetch('/api/v1/operator/payout-settlements/outstanding-debt', {
    cache: 'no-store',
    credentials: 'same-origin',
    signal,
  });
  const data = (await response.json().catch(() => null)) as Partial<OperatorOutstandingDebt> | null;
  if (!response.ok || !data || typeof data.hasOutstandingDebt !== 'boolean') {
    throw new Error(`outstanding-debt ${response.status}`);
  }
  return data as OperatorOutstandingDebt;
}
