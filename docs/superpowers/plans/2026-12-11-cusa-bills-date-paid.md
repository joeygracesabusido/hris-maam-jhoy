# CUSA Bills Date Paid Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add aggregate Amount Paid (screen) and latest-payment Date Paid (screen, Excel, list PDF) to `/cusa/bills`, deriving both from data the API already returns.

**Architecture:** One helper pair in `app/(dashboard)/cusa/bills/page.tsx` next to the existing `formatCurrency`/`formatDate`; all three surfaces (JSX table, `xlsx` row map, `jsPDF` draw) consume it. No API, Prisma, or hook changes — `payments` (desc) and `amountPaid` already reach the page.

**Tech Stack:** Next.js 14 App Router, TypeScript, `xlsx`, `jsPDF` (both already deps), Tailwind/shadcn.

**Spec:** `docs/superpowers/specs/2026-12-11-cusa-bills-date-paid-design.md`

## Global Constraints

- Amount Paid = `CusaBill.amountPaid` aggregate scalar; never re-summed from payments.
- Date Paid = latest `CusaPayment.paymentDate` (`payments[0]`, API desc order); derived from payments, never from `status`; unpaid → `''` (Excel) / `—` (screen, PDF).
- No new dependencies; no API/Prisma/hook/schema changes; no `db:push`.
- Excel amounts stay numeric; new key must appear in rows **and** TOTAL row.
- PDF money columns stay at indices 6/7/8; Date Paid inserted after Balance, before Status.
- `formatDate` uses `timeZone: 'Asia/Manila'`.

## Review Focus

- PARTIAL bill with 2+ payments → latest date shown, aggregate Paid unchanged (Task 1 walkthrough).
- UNPAID bill, `payments = []` → blank date, no crash on `payments[0]` (Task 1 walkthrough).
- Manual `PAID` status with zero payments → blank date (derivation ignores `status`) (Task 1 walkthrough).
- Excel TOTAL row missing the new key → stray column; `tsc` cannot catch it (Task 1 grep).
- Rendered PDF: column overflow past right margin or TOTAL orphaned at page break (Task 2 visual check).

---

### Task 1: Helper + screen table + Excel

**Files:**
- Modify: `app/(dashboard)/cusa/bills/page.tsx` (helpers `:212-222`, Excel `:241-279`, table `:470-549`)
- Test: none — repo has no test framework (`tests/` empty per `AGENTS.md`); gates are `npm run check` + grep + walkthrough.

**Interfaces:**
- Consumes: `CusaBill { amountPaid: number; payments: CusaPayment[] }` (`hooks/use-cusa.ts:38-69`, payments ordered desc by `paymentDate` at `app/api/cusa/bills/route.ts:44`).
- Produces: `getLatestPayment(bill: CusaBill): CusaPayment | undefined`; `getDatePaidLabel(bill: CusaBill, emptyLabel?: string): string` (default `'—'`).

- [ ] **Step 1: Baseline check (fails before change)**

Run: `grep -n "Date Paid" app/(dashboard)/cusa/bills/page.tsx`
Expected: no matches (exit 1).

- [ ] **Step 2: Add helpers + Manila TZ** beside `formatCurrency` (`:212-222`); add `timeZone: 'Asia/Manila'` to `formatDate`:

```tsx
const getLatestPayment = (bill: CusaBill) => bill.payments?.[0]
const getDatePaidLabel = (bill: CusaBill, emptyLabel = '—') => {
  const p = getLatestPayment(bill)
  return p ? formatDate(p.paymentDate) : emptyLabel
}
```

- [ ] **Step 3: Screen columns** — after Amount header/cell (`:479`, `:495`), before Status, add headers `Paid` and `Date Paid`; cells: `formatCurrency(bill.amountPaid)` (right-aligned, `font-mono`, existing cell classes) and `getDatePaidLabel(bill)`. Bump empty-state `colSpan` 9→11.

- [ ] **Step 4: Excel** — in row map (`:245-257`) after `Balance`, add `'Date Paid': getDatePaidLabel(b, '')`; add `'Date Paid': ''` in the same position in the TOTAL object (`:258-270`). Do not rename existing `Paid`/`Amount` keys; amounts stay numeric.

- [ ] **Step 5: Verify**

Run: `grep -n "Date Paid" app/(dashboard)/cusa/bills/page.tsx` → matches in headers, Excel row, TOTAL row.
Run: `npm run check` → pass, no new errors.
Dev walkthrough (`npm run dev` → `/cusa/bills`): UNPAID bill shows blank/`—` date + `₱0.00`; PARTIAL bill shows latest date + aggregate paid; Excel Date Paid column aligns, TOTAL row has no stray column, Paid sums numerically.

### Task 2: List PDF + full verification

**Files:**
- Modify: `app/(dashboard)/cusa/bills/page.tsx` (`handleExportPDF` `:281-383`: headers/colWidths `:287-288`, right-align `:312`, row draw `:344-364`, TOTAL `:374-379`)
- Test: none — visual PDF check is the gate (no test framework).

**Interfaces:**
- Consumes: `getDatePaidLabel` from Task 1.
- Produces: 11-column PDF (Status becomes index 10); indices 6/7/8 and TOTAL money offsets unchanged.

- [ ] **Step 1: Headers + widths** — insert `'Date Paid'` after `'Balance'`; replace `colWidths` with `[10, 30, 16, 56, 16, 22, 32, 32, 32, 28, 24]` (sum 298mm ≤ ~336mm usable). Right-align list stays `[6, 7, 8]`.

- [ ] **Step 2: Row draw** — after the Balance `doc.text` (`:361`) and `x += colWidths[8]`, add `doc.text(fitText(getDatePaidLabel(b), colWidths[9]), x + 1, y + 4.2)` then `x += colWidths[9]` before the Status draw (now `colWidths[10]`). TOTAL row (`:374-379`): no change needed (insertion is after the money columns) — confirm offsets still land on 6/7/8.

- [ ] **Step 3: Verify rendered PDF** — dev walkthrough: export PDF; check header repeats on page 2+, Date Paid column present on every page, no text past the right margin, TOTAL row on the correct page with correct sums, long tenant names truncate via `fitText`. Cross-check one PAID bill: PDF date = screen date = Excel date.

- [ ] **Step 4: Regression + full gate**

Run: `npm run check` → pass.
Walkthrough: single-bill Printer icon → `/cusa/bills/[id]/print` PAYMENT HISTORY unchanged; filters (status/quarter/year/tenant) → Excel rows = table rows = PDF `TOTAL (n)`; EMPLOYEE role still redirected from the page.

- [ ] **Step 5: Commit** (only if owner asks — not requested yet)

```bash
git add app/\(dashboard\)/cusa/bills/page.tsx docs/superpowers/specs/2026-12-11-cusa-bills-date-paid-design.md docs/superpowers/plans/2026-12-11-cusa-bills-date-paid.md
git commit -m "feat(cusa): show amount paid + date paid in bills table, excel and pdf"
```
