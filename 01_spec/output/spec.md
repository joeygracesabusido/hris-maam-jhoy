# Meralco Bill — Stage 1 Spec

## Summary

Add one admin-only **Meralco Bill** sidebar item that opens `/meralco`, a page listing every Meralco electricity bill. It records the actual amounts from the Meralco statement (no tariff/readings engine), supports payments, and posts GAAP double-entry journal entries. Mirrors the Water Bills page; CUSA's no-journal pattern is explicitly rejected.

## Acceptance criteria

- [x] One sidebar item labelled "Meralco Bill" (`adminOnly`), clicking it opens `/meralco`.
- [x] Page defaults to "All Billing" with bill rows, filters, summary totals, Excel and PDF export.
- [x] Prisma models `MeralcoBill` + `MeralcoPayment`, compound unique on `(accountNo, billingMonth, billingYear)`.
- [x] Bill POST is Zod-validated, duplicate-safe (409), and posts Dr 5261 Electricity / Cr 2100 AP.
- [x] Payment POST is Zod-validated, allows partial payment, and posts Dr 2100 AP / Cr 1110 Cash.
- [x] VOID posts a balanced reversing JE, preserves the original JE, and is refused when payments exist.
- [x] EMPLOYEE is redirected from `/meralco` and receives 403 from every `/api/meralco/*` route.
- [x] `branchId` is stored on bills and copied to JEs; `branchId=all` returns consolidated data.
- [x] All generated JEs are balanced and child journal lines are deleted explicitly before parent JEs.
- [x] Verification gates pass: `npm run check`, `npm run build`, and the four check scripts.

## Expected files

- `prisma/schema.prisma` (two models + back-references)
- `lib/meralco-billing.ts`, `lib/meralco-validation.ts`
- `app/api/meralco/bills/route.ts`, `app/api/meralco/bills/[id]/route.ts`
- `app/api/meralco/payments/route.ts`, `app/api/meralco/payments/[id]/route.ts`
- `hooks/use-meralco.ts`, `lib/query-keys.ts`
- `app/(dashboard)/layout.tsx`, `middleware.ts`, `app/(dashboard)/meralco/page.tsx`
- `scripts/check-meralco-*.ts`, `scripts/self-check-meralco.ts`
- `docs/superpowers/specs/2026-12-08-meralco-bill-design.md`

## Affected concerns

- **RBAC:** yes — `hasAdminAccess()` on all six route handlers (middleware bypasses `/api/*`).
- **Branch filter:** yes — `branchId` on bills and JEs; `all` means no filter.
- **Manila timezone:** yes — `+08:00` month boundaries; reviewer flagged UTC defaults in the page as a deferred nit.
- **Journal/accounting:** yes — 5261/2100/1110; no VAT/EWT in v1 pending CPA decision.
- **Prisma schema:** yes — additive models and indexes.

## Open questions

- VAT (2320) / EWT (2340) treatment for commercial Meralco accounts — deferred to CPA decision.
- Bulk import of Meralco statement files — explicitly out of scope for v1.

## Database approval

This feature required `prisma db push` against the shared MongoDB database to create `meralco_bills` and `meralco_payments`. The human approved Approach B in the design/plan that explicitly included that step before it was executed.
