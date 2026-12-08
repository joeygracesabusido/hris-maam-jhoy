# Tenant Water Bills on Dashboard — Stage 1 Spec

## Summary

Add a tenant search (select) to `/dashboard` that shows water billing data for one tenant, or every tenant when "All Tenants" is selected, together with an Excel export button and a PDF print button for the displayed rows. The existing employee/attendance dashboard is unchanged.

## Acceptance criteria

- [ ] `/dashboard` shows a "Tenant Water Bills" card for non-EMPLOYEE users (the EMPLOYEE view returns early and never mounts it).
- [ ] A tenant select lists "All Tenants" plus every tenant; choosing one filters the bills to that tenant via `tenantId`, choosing All shows every bill.
- [ ] The card shows bill rows (bill no, tenant, period, consumption, amount, paid, balance, status) with totals for amount, paid and balance.
- [ ] "Excel" exports exactly the displayed rows plus a TOTAL row as `.xlsx` (existing `xlsx` dependency).
- [ ] "PDF Print" builds a PDF of exactly the displayed rows plus totals with `jspdf` (existing dependency), opens the print dialog, and the user can also save it as PDF.
- [ ] Buttons are disabled when there are no rows; empty and loading states are rendered.
- [ ] `npm run check` passes.

## Expected files

- `app/(dashboard)/dashboard/page.tsx` (new card component in the same file)
- No API, schema or hook changes: `useTenants()` and `useBills({ tenantId })` already exist and `/api/water/bills` already accepts `tenantId`.

## Affected concerns

- **RBAC:** no new API route. Card is only mounted in the non-EMPLOYEE dashboard view, matching the admin-only Water Billing sidebar.
- **Branch filter:** not added; mirrors `/water/bills`, which calls `useBills` without a branch filter.
- **Manila timezone:** no date arithmetic; periods are stored billing month/year, due dates formatted as-is.
- **Journal/accounting:** none, read-only display.
- **Prisma schema:** none.

## Open questions

None.
