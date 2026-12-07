/**
 * UC-82 / screen #105 (Commission Statements) is kept in the codebase but hidden from the
 * Service Provider workspace until real revenue exists. Set
 * NEXT_PUBLIC_PROVIDER_COMMISSION_STATEMENTS_ENABLED=true (build-time) to restore the menu
 * entry and route. Temporary deviation from UC-82 scope; needs scope-owner confirmation.
 */
export function isProviderCommissionStatementsEnabled(
  value: string | undefined = process.env.NEXT_PUBLIC_PROVIDER_COMMISSION_STATEMENTS_ENABLED,
): boolean {
  return value === 'true';
}
