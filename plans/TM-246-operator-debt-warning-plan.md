# TM-246 plan (FE)

1. Test trước: `src/features/operator/payout-debt/__tests__/OperatorDebtWarning.test.tsx` và `outstandingDebtProxy.test.ts`. Red: chưa có module.
2. `outstandingDebtProxy.ts` (dùng lại `requireOperatorToken` và `forward` của commissionProxy, nay được export), route `app/api/v1/operator/payout-settlements/outstanding-debt/route.ts`.
3. `outstandingDebtService.ts`, `OperatorDebtWarning.tsx`; gắn vào `OperatorDashboard.tsx`.
4. Kiểm: `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`.
