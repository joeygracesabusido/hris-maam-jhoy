# Tenant Water Bills on Dashboard — Stage 2 Notes

## Criteria status

All criteria in `01_spec/output/spec-tenant-water-bills-dashboard.md` are implemented. Runtime output of the Excel/PDF files was not opened manually (no browser walkthrough available here) — flagged for the verifier.

## Decisions

- New `TenantBillsCard` component lives in `app/(dashboard)/dashboard/page.tsx` and is only mounted in the non-EMPLOYEE view, so EMPLOYEE users never fetch tenant/bill data.
- Reused existing hooks `useTenants()` and `useBills({ tenantId })`; `/api/water/bills` already accepts `tenantId`, so no API, schema or hook changes.
- Reused the already-installed `xlsx` and `jspdf` dependencies, following the export pattern in `app/(dashboard)/water/bills/page.tsx`.
- PDF button calls `doc.autoPrint()` and opens the blob URL, so it both prints and lets the user save the PDF.
- No branch filter on this card, mirroring `/water/bills` which also calls `useBills` without one.

## What the verifier should check extra hard

- Selecting one tenant filters the table to that tenant; "All Tenants" shows every bill.
- The Excel rows and PDF rows match exactly what the table displays, including the TOTAL row.
- EMPLOYEE can still not reach the card (early return) and the buttons are disabled on an empty result.
