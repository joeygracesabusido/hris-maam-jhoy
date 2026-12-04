# 13th Month Pay Export — Short Design

## Intent
Add Excel and PDF export to the existing read-only 13th Month Pay report at `/payroll/13th-month`, so ADMIN/HR can archive and share the computation.

## Scope
- One file: `app/(dashboard)/payroll/13th-month/page.tsx`
- Buttons: Excel + PDF beside the year selector, disabled while loading or empty
- Excel: 2 sheets — `13th Month Pay` (one row per employee + TOTAL) and `Monthly Breakdown` (per employee per month)
- PDF: jsPDF portrait legal, title + year + generated date, table with right-aligned numerics, totals row
- Client-side only; consumes rows already fetched from `GET /api/payroll/13th-month?year=YYYY`

## Approaches considered
1. Client-side export mirroring water/bills (chosen) — zero API/DB change, reuses installed `xlsx` + `jspdf`, matches house pattern.
2. Server-side export endpoint — rejected: duplicates the ADMIN/HR 403 auth surface for data the client already holds.
3. Print page route (like `/reports/print-payroll`) — rejected: overkill for a 5-column report; the ask was export buttons on this page.

## Non-goals
- No signature/certification block in the PDF
- No CSV, no multi-year export
- No API, schema, or auth changes

## Verification
- `npx tsc --noEmit --skipLibCheck`, `npx eslint` on the file, `npm run build`
- Browser QA: buttons render/disable correctly; Excel TOTAL matches on-screen footer; PDF is one portrait page with matching totals; year switch refreshes exports.
