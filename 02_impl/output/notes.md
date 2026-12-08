# Meralco Bill — Stage 2 Implementation Notes

## Criteria status

All criteria in `01_spec/output/spec.md` are DONE. No criterion was dropped.

## Decisions and rulings

- **Statement-backed amounts, no tariff engine.** Meralco already computes the bill; v1 records the statement total rather than recomputing tiers/readings.
- **One sidebar item, no submenu.** A single click opens `/meralco` as requested; payments are recorded from the bills table.
- **DELETE rules.** UNPAID/PARTIAL bills can be hard-deleted with explicit journal-line and JE deletion. PAID bills are refused. VOID bills are refused so the reversing JE stays in the GL.
- **assertBalanced** compares both sides rounded to 2dp; a strict `abs(diff) > 0.01` swallowed a one-cent gap through floating point.
- **Sequence computed outside `$transaction`**, with the compound unique and `P2002 → 409` as the real guard (CUSA 2026-07-13 race).
- **Zod validation** added to all POST/PATCH bodies after the repo's ICM rules were updated mid-session.
- **Payment JE reference** includes the payment record id suffix because the live DB has a unique index on `journal_entries.reference`; a date-only sequence collided with a voided JE from an earlier test run.

## Surprises

- `prisma generate` initially failed with `EPERM` renaming the Windows query-engine DLL because the running dev server held it; the dev server was stopped and restarted.
- `npm run db:push` removed five stale indexes absent from the schema. No data was removed.
- Fresh whole-branch review found the payment JE posted backwards (AR-collection pattern instead of payable settlement) and a stranded reversal JE after deleting a void bill. Both were fixed with RED→GREEN checks.
- `/meralco` First Load JS is 333 kB because xlsx and jspdf are bundled into the page (same shape as `/water/bills` at 336 kB).

## What the verifier should check extra hard

- Payment JE direction by account code (2100 debit, 1110 credit).
- VOID of a partially paid bill is refused; deleting a VOID bill is refused; no POSTED `MER-BILL-*`/`MERPAY-*` JE without a source document.
- Employee 403 on direct API calls, not just page redirect.
- Zod 400 on invalid `paymentMethod` and malformed bodies.
