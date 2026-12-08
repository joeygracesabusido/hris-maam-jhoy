# Meralco Bill — Stage 3 Verification Report

**Verdict: SHIP** (with listed deferred nits; no blocker or should-fix remains open).

Verification run: `npm run check` (ESLint + `tsc --noEmit`) passed; `npm run build` passed with `/meralco` in the route table; `npx tsx scripts/check-meralco-{helpers,api,hooks,ui}.ts` and `npx tsx scripts/self-check-meralco.ts` all passed. A fresh reviewer checked commits `2121339..6ddf904` and its blocking findings were fixed and re-verified.

## Criteria

| Criterion | Result | Evidence |
|---|---|---|
| Sidebar item opens `/meralco` | PASS | `check-meralco-ui.ts` (source + HTTP 200 ADMIN) |
| EMPLOYEE blocked | PASS | HTTP 307 on `/meralco`, 403 on all Meralco API routes |
| All Billing list, filters, totals, Excel/PDF | PASS (code) / UNTESTED (output) | Page implemented; export files not opened/validated manually |
| Prisma models + compound unique | PASS | `prisma validate`, `db:push`, `self-check-meralco.ts` |
| Bill JE Dr 5261 / Cr 2100, balanced | PASS | `check-meralco-api.ts` reads JE lines and asserts balance |
| Payment JE Dr 2100 / Cr 1110, balanced | PASS | account-code assertion by code in `check-meralco-api.ts` |
| Duplicate bill → 409 | PASS | second POST returns 409 in API check |
| VOID reversal, original preserved | PASS | reversal JE checked; original still POSTED |
| VOID of PARTIAL bill refused | PASS | PATCH returns 400 in API check |
| Delete VOID bill refused | PASS | DELETE returns 400 in API check |
| Payment delete recomputes status | PASS | bill back to UNPAID / 0 / total |
| Zod on POST/PATCH bodies | PASS | invalid `paymentMethod` → 400 |
| branchId on bill + JE, `all` handling | PASS (code) / UNTESTED (live) | No branch-selected browser scenario exercised |
| Explicit journal-line deletion before JE delete | PASS | bill DELETE path + self-check orphan-entry assertion |
| Manila month boundary | PASS | helper check asserts `+08:00` range; JE date fallback asserted |
| Production build | PASS | `npm run build`, 102/102 static pages |

## Findings

**Blocker:** none open. The two blockers found in the fresh review (inverted payable posting, stranded reversal JE after void delete) were fixed and verified RED→GREEN.

**Should-fix:** none open. Four important findings from the same review (void with payments, payment-deletion status, arbitrary status writes, wrong JE date fallback) were fixed and verified.

**Nit (deferred):**
1. UTC-derived date/month defaults in the page can be off by one between 00:00–08:00 PHT; the date field is editable.
2. Overpayment is silently capped at the balance; an amount rounding to ₱0 still creates a zero-value JE.
3. Malformed `month`/`year`/`branchId` query parameters can surface as 500 rather than 400.
4. `branchId=all` beyond 100 bills is capped by the list `take` limit (matches Water/CUSA behavior).

## Risks the human must know

- VAT/EWT treatment for commercial Meralco accounts is deliberately unset pending a CPA decision.
- The live MongoDB has a unique index on `journal_entries.reference` that is not expressed in `prisma/schema.prisma`; JE references must stay globally unique.
- No feature branch or PR was created — the commits are directly on `main`, and pre-existing uncommitted Water files were left untouched.
