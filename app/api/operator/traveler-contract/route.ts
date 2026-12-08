import { proxyOperatorContracts } from '@/features/operator/contracts/operatorContractsProxy';

function forward(request: Request) {
  return proxyOperatorContracts(request, ['traveler-pdf']);
}

export { forward as GET, forward as PUT };
