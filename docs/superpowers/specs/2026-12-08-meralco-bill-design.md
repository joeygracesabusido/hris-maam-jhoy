# Meralco Bill Module — Unified System Design (2026-12-08)

Status: **DESIGN ONLY — awaiting human approval.** No product code is written until approved.

## BLUF

Add one admin-only sidebar item **Meralco Bill** that opens a page listing every Meralco
electricity bill, with the same shape as the Water Bills page (filters, "All Billing"
default, summary bar, Excel/PDF export, payments). Unlike CUSA (which has no GL), Meralco
bills **must** post GAAP double-entry journal entries: expense on bill, AP release on
payment. The smallest complete version records the **actual amounts from the Meralco
statement** instead of building a tariff/readings engine nobody asked for.

## 1. Why / intent

The company receives Meralco statements but has no place to see them. Accounting needs
electricity expense and the corresponding liability recorded, branch-aware, and visible
alongside the other utility modules.

## 2. Goals / non-goals / anti-goals

| MECE bucket | Content |
|---|---|
| Goals | Sidebar click opens the bill page; list all bills with no filters; create bill from statement; record payment; balanced JEs; Excel/PDF export; RBAC + branch isolation. |
| Non-goals | Meralco tariff engine, meter readings, rate tiers, statement-file auto-ingestion, per-bill HTML print page, Python in the Next runtime. |
| Anti-goals | Copying CUSA's no-journal behavior (breaks GAAP); crediting income on a vendor bill; mutating/deleting posted JEs; relying on MongoDB cascade. |

## 3. Constraints discovered (recon + tools)

- Next.js 14 App Router, React 18, Prisma 5.22 + MongoDB Atlas, strict TS, xlsx + jspdf already installed.
- `app/(dashboard)/layout.tsx:11-129`: `NavItem { href, label, icon, adminOnly?, subItems? }`.
  Water group at 58-68, CUSA group at 69-85; open-state wiring at 140/141, 215/216, 230-237.
- `middleware.ts:43-59` blocks EMPLOYEE from `/water`, `/cusa`; **lines 29-32 return
  `NextResponse.next()` for every `/api/*`** → API routes must authorize themselves.
- Prisma schema: `WaterBill` has `journalEntryId`; `CusaBill` does not. `JournalEntry`
  (623-648) has `waterBills/waterPayments` back-refs but no CUSA ones.
- `lib/water-billing.ts` hardcodes 1110/4120/1200; no Meralco/electric helper exists.
- `scripts/seed-coa.ts:179-180` has 5260 Utilities, **5261 Electricity**; 1110, 2100,
  2320, 2340 also exist. Live COA must still be verified before posting.
- `lib/prisma-transaction.ts` provides `retryableTransaction()` (2 retries, backoff).
- Water/CUSA bill pages never send `branchId`; filtering is API-side only.
- Graphify knowledge graph exists (1710 nodes); queried for module patterns — no Meralco
  nodes exist yet. Context7 confirmed MongoDB interactive transactions exist in Prisma 5.x
  (`$transaction` GA since 4.7; isolation levels unsupported on Mongo; current Prisma 7+
  docs moved to driver sessions — do **not** upgrade as part of this feature).
- **Env:** `.env` appeared during this session and now contains a redacted-valid
  `DATABASE_URL`; the originally failing dev server must be restarted to pick it up.
- "Laya" is not an installed tool/skill in this environment — nothing was fabricated for it.

## 4. Approaches considered

| Approach | What it is | Trade-off | Verdict |
|---|---|---|---|
| A. Read-only ledger | Models + import of statements + one list page; no JEs, no payments | Smallest, but no accounting event; fails the GAAP intent when bills need to be recognized | Rejected |
| B. Statement-backed + double-entry (recommended) | Record actual statement amounts; Bill → JE (5261/2100), Payment → JE (1110/2100); Water-style list page + exports | Moderate code; full GAAP; no tariff engine | **Recommended** |
| C. Full Water clone | Accounts, readings, rates/tiers, computed consumption, generation, payments, print | Largest; recomputes what Meralco already bills; extra judgment calls | Rejected for v1 |

Human picks one. Recommendation: **B** — it satisfies "like Water Bill" and GAAP without
building a second billing engine.

## 5. Unified design (Approach B)

### 5.1 Data model (`prisma/schema.prisma`, additive)

- `MeralcoBill`: `id`, `billNo @unique`, `accountNo`, `billingMonth Int`, `billingYear Int`,
  `kwh Float @default(0)`, `totalAmount Float`, `amountPaid Float @default(0)`,
  `balance Float`, `dueDate DateTime @db.Date`, `statementDate DateTime @db.Date?`,
  `status String @default("UNPAID")`, `journalEntryId String? @db.ObjectId` +
  optional `journalEntry`, `branchId String? @db.ObjectId` + `branch`, `notes String?`,
  `payments MeralcoPayment[]`, timestamps.
  Indexes: `@@unique([accountNo, billingMonth, billingYear])` (real idempotency guard),
  `@@index([branchId, billingYear, billingMonth])`, `@@index([status, dueDate])`,
  `@@index([billingYear, billingMonth])`. `@@map("meralco_bills")`.
- `MeralcoPayment`: `id`, `billId` + required `bill`, `paymentNo @unique`, `amount Float`,
  `paymentDate DateTime @db.Date`, `paymentMethod String`, `referenceNo String?`,
  `notes String?`, `journalEntryId?` + optional `journalEntry`, timestamps.
  `@@index([billId, paymentDate])`. `@@map("meralco_payments")`.
- Back-references required by Prisma: `JournalEntry.meralcoBills`,
  `JournalEntry.meralcoPayments`, `Branch.meralcoBills`.
- No new enum: statuses are `String` (`UNPAID | PARTIAL | PAID | VOID`), `OVERDUE` derived
  from `dueDate`, matching Water/CUSA.
- No `MeralcoAccount`, `MeralcoReading`, `MeralcoRate` in v1 — `accountNo` is a field.
- Money stays `Float` (Mongo has no Decimal in Prisma 5.x); round to 2dp on write, compare
  with 0.01 epsilon. `@db.Date` ranges are built from explicit `+08:00` instants.

### 5.2 Accounting (CPA / GAAP)

```
Bill posted:      Debit  5261 Electricity Expense  = totalAmount
                  Credit 2100 Accounts Payable     = totalAmount

Payment posted:   Debit  1110 Cash on Hand         = amount
                  Credit 2100 Accounts Payable     = amount

Void:             Reversing POSTED JE (swap debit/credit), bill.status = VOID.
                  Never delete a posted JE.
```

- `JournalEntry`: `reference = MER-BILL-<billNo>` / `MERPAY-<paymentNo>` (unique),
  `status = POSTED`, `date` in the billing period, `branchId` copied from the bill.
- Assert `|Σdebit − Σcredit| < 0.01` before insert; zero-amount bills get no JE.
- CPA gates before coding: confirm live COA has 5261/2100/1110 active; decide VAT
  treatment (Meralco residential is VAT-exempt; commercial may need 2320 Input VAT) and
  whether EWT applies (usually not for utilities). No VAT/EWT in v1 unless confirmed.
- Expense recognition: electricity is an operating expense on usage (5261), not an asset;
  accrue AP even when cash settles later.

### 5.3 API surface (all under `/api/meralco/**`)

| Route | Methods | Behavior |
|---|---|---|
| `bills/route.ts` | GET, POST | GET: filters status/month/year/accountNo/branchId (`branchId=all` → no filter), `limit` capped 100, includes `payments` + `journalEntry.lines`, newest first. POST: manual statement entry (accountNo, month, year, kWh, totalAmount, dueDate, statementDate, branchId, notes); duplicate `(accountNo, month, year)` → 409; creates bill + JE in one `retryableTransaction`. |
| `bills/[id]/route.ts` | GET, PATCH, DELETE | GET detail; PATCH allows status change to VOID via reversing JE, or edits to non-posted fields; DELETE only for DRAFT/unposted bills, explicitly `journalLine.deleteMany` before `journalEntry.delete`. |
| `payments/route.ts` | GET, POST | GET filters billId/method/date; POST allows partial payments (`min(balance, amount)`), updates `amountPaid/balance/status` + posts JE in the same transaction. |
| `payments/[id]/route.ts` | GET, DELETE | GET detail; DELETE voids JE, removes payment, recomputes bill balance/status. |

- Every route starts with `hasAdminAccess((await cookies()).get('userRole')?.value)` → 403.
- Sequence (`MER-YYYYMM-NNNN`, `MERPAY-YYYYMMDD-NNNN`) computed **outside** `$transaction`
  (CUSA 2026-07-13 race); `billNo/paymentNo @unique` + `P2002 → 409` is the final guard.
- Required-relation includes must use a **non-empty** filter (`entry: { status: { not: 'VOID' } }`)
  or no nested required include at all — otherwise orphaned lines cause the known
  "Inconsistent query result" 500.

### 5.4 UI / navigation

- One nav item (no subItems in v1) so a single click opens the page:
  `{ href: '/meralco', label: 'Meralco Bill', icon: Zap, adminOnly: true }` in
  `app/(dashboard)/layout.tsx`. Add `/meralco` to `middleware.ts` restrictedPaths.
- `app/(dashboard)/meralco/page.tsx` is a client page modeled on
  `app/(dashboard)/water/bills/page.tsx`: default **All Billing** (empty month/year),
  search + month/year/status filters, summary bar (`N bills | Total | Paid | Balance`),
  table (Bill No, Account, Period, kWh, Amount, Paid, Balance, Payment Date/Mode/Ref, Status,
  Actions), Add Bill and Record Payment dialogs, Excel (`xlsx`) + PDF (`jspdf`) export with
  one row per bill and a TOTAL row (copy the Water export logic verbatim, incl. `fitText`).
- `hooks/use-meralco.ts` + `queryKeys.meralco` factory (same `all/lists/list/details/detail`
  pattern as cusa/water); invalidate bills/payments after mutations.
- Dark-mode classes and `overflow-x-auto` wrapper as in Water.
- No per-bill print page in v1 (PDF export covers printing).

### 5.5 Security / branch

- Page blocked by middleware; **API independently blocked** by `hasAdminAccess()`.
- `branchId` stored on bill and copied to JE; GET honors `branchId` query param;
  `all` → consolidated. No new cookie/env; no branch-selector UI in v1 (field only).

### 5.6 Verification gates

`npx prisma validate` → `npx prisma generate` → `npm run db:push` (operator, never in build)
→ `npx tsc --noEmit --skipLibCheck` → `npm run lint` → `npm run build` → dev-server smoke:
ADMIN list with/without branch, EMPLOYEE page redirect **and direct API 403**, duplicate
POST → 409/no extra JE, payment → balanced JE and 1200/2100 balance movement, VOID →
reversal JE, self-check script (`scripts/self-check-meralco.ts`, excluded from build) asserting
unique billNo, balanced JEs, no orphan lines, no branch leaks.

## 6. Consolidated sub-agent inputs (compacted)

| Role | Responsibilities (scope) | Implementation plan (key steps) | Code examples (kept) | Best practices (kept) |
|---|---|---|---|---|
| Python expert | Optional offline CSV→JSON normalizer; **concluded not needed for v1** | Confirm real need; fix contract; only then write `scripts/meralco_import.py` | stdlib `csv`/`Decimal`, dedupe `(accountNo, billingPeriod)` → `scripts/meralco-staging.json` | Money as string via Decimal; `utf-8-sig`; fail per row; never write to Mongo from Python; header aliases guessed until a real statement is seen |
| MongoDB engineer | Physical model: fields, compound indexes, ObjectId, `+08:00` ranges, transactions, aggregation | Two collections + two back-refs; unique `(accountNo, month, year)`; sequence outside txn; explicit child deletes | Prisma models above; `new Date('YYYY-MM-01T00:00:00+08:00')` half-open range; `$runCommandRaw` totals | `where: { entry: {} }` is unsafe; no cascade reliance; `Float` rounded 2dp; cap `take`; P2002→409 |
| Database Architect | Conceptual model + GAAP semantics; CPA judgment calls | State machine `UNPAID→PARTIAL→PAID`, terminal `VOID`; accrual/payment/reversal JEs; verify COA codes | The three JE postings in §5.2 + balance assert | Never credit income on a vendor bill; OVERDUE derived; confirm 5261/2100/1110/2320/2340 in live COA; VAT/EWT is a CPA decision |
| DevOps engineer | Env/config gate, Prisma sequencing, CI gates, RBAC, rollout | Gate 0 = reachable DB URL + secret; validate→generate→db push→tsc→lint→build; `/meralco` in middleware + per-route auth; preview-first rollout | `Copy-Item .env.example .env`; `npx prisma validate`; `hasAdminAccess()` guard snippet | Keep `scripts/` excluded; Vercel never runs `db push`; additive schema rollback = redeploy previous build |
| QA engineer | Acceptance matrix, regression guards, self-check | Self-check script + ordered verification commands; RBAC/branch/accounting edge cases | `assert`-based `scripts/self-check-meralco.ts` | Catch duplicate billNo, unbalanced JE, orphan lines, EMPLOYEE API access, branch leakage; delete children first |

## 7. Handled vs left to builder

- Handled here: scope choice, data shape, accounting rules, API/auth/branch rules, UI shape, verification gates, sub-agent consolidation.
- Left to builder after approval: exact file edits, converting this design into a task plan, and the implementation itself.
