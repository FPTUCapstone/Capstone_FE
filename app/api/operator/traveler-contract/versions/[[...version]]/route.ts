import { proxyOperatorContracts } from '@/features/operator/contracts/operatorContractsProxy';

export async function GET(request: Request, context: { params: Promise<{ version?: string[] }> }) {
  const { version } = await context.params;
  return proxyOperatorContracts(request, ['traveler-versions', ...(version ?? [])]);
}
