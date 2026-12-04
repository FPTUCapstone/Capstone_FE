# TM-82 Amendment 1 (Web) — plan
Spec: `specs/TM-82-amendment-1-spec.md`. One file of production code, one test file.
1. RED: add tests AC1, AC2, AC3, AC5, AC6 to `src/features/operator/tours/components/UpdateTourPackageView.test.tsx`; run `npx vitest run <file>`; AC1/AC6 must fail.
2. GREEN: in `UpdateTourPackageView.tsx` make `handleSaveDraft` return `Promise<boolean>`; `handleSubmitDraft` saves first when `isDirty`, guarded by a ref; keep the Save button behaviour.
3. Review against spec; `npm run lint && npm run typecheck && npm test && npm run build`.
DoD: all gates green, no new strings, diff limited to those two files plus spec/plan.
