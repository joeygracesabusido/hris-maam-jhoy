# CUSA Bills — Date Paid + Amount Paid (design)

Date: 2026-12-11 · Route: `/cusa/bills` · Status: approved by owner (latest-payment semantics, Approach A)

## Intent

Show, per bill, how much has been paid in total and when the most recent
payment was made — on the screen table, the Excel export, and the list PDF.
Single-bill print (`/cusa/bills/[id]/print`) already shows per-payment
Date + Amount and is verify-only.

## Definitions (decided)

- **Amount Paid** = `CusaBill.amountPaid` aggregate scalar
  (`prisma/schema.prisma:1306`). Never re-summed from payments; the scalar is
  the system of record, written in the payment transaction.
- **Date Paid** = latest `CusaPayment.paymentDate` (`payments[0]`; list API
  orders payments desc — `app/api/cusa/bills/route.ts:44`). Derived from
  payments only, never from `status` (manual PATCH can set `PAID` with zero
  payments). Unpaid → blank (`''` Excel, `—` screen, `-` PDF). Screen `Paid`
  shows `₱0.00` at zero.
- **Amount** (existing column) = `totalAmount`, unchanged.

## Approaches considered

- **A (chosen): client-side derivation in one file.**
  `app/(dashboard)/cusa/bills/page.tsx` only. Screen +2 cols (Paid,
  Date Paid), Excel +1 key (Date Paid), list PDF +1 col (Date Paid).
  Smallest diff; all three surfaces share one helper; no API/schema change.
- **B (deferred):** backend-derived `lastPaymentDate` in list+detail APIs +
  hook type. Rejected for now: API already returns `payments[]`; duplicating
  the derivation across 3 files adds contract surface for a display-only need.
- **C (rejected):** water-style list of all payment dates joined `; `
  (`app/(dashboard)/water/bills/page.tsx:200-204`). Faithful for partials but
  clutters the table and overflows the PDF width budget.
- Rejected: a separate latest-payment *amount* column — two different
  "paid" numbers that only tie on single-payment bills; reconciliation hazard.

## Scope

In: table columns (`page.tsx:474-495`), Excel keys (`:245-270`, incl. TOTAL
row), list-PDF columns/widths (`:287-379`), shared `formatDate` gains
`timeZone: 'Asia/Manila'` (one line; also corrects Due Date near midnight,
per `app/CONTEXT.md:46`).

Out: API routes, Prisma schema (no `paidAt`, no `db:push`, no backfill), hook
types (`payments`/`amountPaid` already typed — `hooks/use-cusa.ts:54,58`),
single-bill print page, payment recording flow, pagination/branch UI
(none exists on this page).

Pre-existing, separately approved only: RBAC + `force-dynamic` missing on
`/api/cusa/bills*`; bill delete orphans `CusaPayment` rows (MongoDB has no
cascade). Flagged by backend review; not bundled into this display change.

## Constraints

- No new dependencies (`xlsx`/`jsPDF` already used client-side).
- Excel amounts stay numeric; Excel key order = column order; TOTAL row must
  carry the new key (`''`) or a stray column appears.
- PDF: 5 coupled hardcodings (headers, `colWidths`, right-align indices
  `[6,7,8]`, draw sequence, TOTAL offset). Insert Date Paid after Balance,
  before Status → indices 6/7/8 and TOTAL offsets unchanged, Status becomes
  index 10. Widths sum ≈306mm of ~336mm usable — shrink Tenant (80→~56mm);
  must be visually verified on a rendered PDF.
- Exports cover all filtered rows (no pagination); buttons already say so.

## Verification (no test framework in repo)

`npm run check`, then dev-server walkthrough on `/cusa/bills`:
UNPAID (blank date) · PARTIAL multi-payment (latest date + aggregate paid) ·
PAID single-payment (table = Excel = PDF values) · filters (row counts and
PDF `TOTAL(n)` agree) · multi-page PDF (header repeats, no overflow) ·
single-bill print unchanged · EMPLOYEE role cannot reach the page.
