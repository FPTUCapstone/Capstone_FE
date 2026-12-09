import { proxyOperatorOutstandingDebt } from "@/features/operator/payout-debt/outstandingDebtProxy";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  return proxyOperatorOutstandingDebt(request);
}
