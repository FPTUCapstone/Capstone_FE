import { proxyOperatorContracts } from '@/features/operator/contracts/operatorContractsProxy';

function forward(request: Request, context: { params: Promise<{ version?: string[] }> }) {
  return context.params.then(({ version }) =>
    proxyOperatorContracts(request, ['traveler-versions', ...(version ?? [])]),
  );
}

export { forward as GET, forward as POST, forward as DELETE };
