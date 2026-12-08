# Tenant Water Bills on Dashboard — Stage 3 Verification Report

**Verdict: SHIP** (runtime export output untested; see findings).

## Criteria

| Criterion | Result | Evidence |
|---|---|---|
| Card shown for non-EMPLOYEE users | PASS (code) | `TenantBillsCard` rendered in the admin view, after the EMPLOYEE early return |
| Tenant select filters via `tenantId`, All = no filter | PASS (code) | `useBills(tenantId ? { tenantId } : undefined)`; API GET reads `tenantId` |
| Bill rows + totals | PASS (code) | Table renders bill no, tenant, period, consumption, amount, paid, balance, status; footer sums |
| Excel export of displayed rows + TOTAL | PASS (code) / UNTESTED (file) | `XLSX.utils.json_to_sheet` from the same `rows` array; file not opened |
| PDF print of displayed rows + TOTAL | PASS (code) / UNTESTED (output) | jsPDF legal landscape, `autoPrint()` + blob URL; print dialog not exercised |
| Buttons disabled when empty; loading/empty states | PASS (code) | `disabled={rows.length === 0}`, loading and "No bills found" branches |
| `npm run check` passes | PASS | ESLint 0 errors (only pre-existing warnings), `tsc --noEmit` clean |

## Findings

**Blocker:** none.
**Should-fix:** none.
**Nits:**
- Excel/PDF output was not opened in a browser; only type-checked and code-reviewed.
- The "All Tenants" view loads every bill ever recorded. If that gets slow, add month/status filters to the card.
- `/dashboard` First Load JS grows because xlsx and jspdf are bundled statically, same shape as `/water/bills`.

## RBAC / branch / timezone / accounting / Mongo hunt

- RBAC: no new API route. Card is only mounted for roles that middleware already allows into `/water`; EMPLOYEE returns early.
- Branch: no branch filter added, consistent with `/water/bills`. No accounting queries touched.
- Manila timezone: no date arithmetic; stored billing month/year and due date are formatted as-is.
- Accounting/Mongo: read-only display, no writes, no journal impact.
