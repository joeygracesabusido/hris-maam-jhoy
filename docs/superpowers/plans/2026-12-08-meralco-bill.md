# Meralco Bill Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an admin-only Meralco Bill sidebar item and `/meralco` page listing all Meralco bills, with statement-backed bill/payment entry and GAAP double-entry journal postings.

**Architecture:** Copy Water's bill flow (models → API → hooks → page) but replace the AR/income postings with electricity-expense/AP postings. CUSA's no-journal pattern is explicitly not copied. No tariff engine, readings, rates, or Python importer in v1.

**Tech Stack:** Next.js 14 App Router, React 18, Prisma 5.22 + MongoDB, TanStack Query, xlsx, jspdf, date-fns, Tailwind/shadcn, cookie auth.

**Spec:** `docs/superpowers/specs/2026-12-08-meralco-bill-design.md`

## Global Constraints

- Strict TypeScript: no `any`; follow each file's existing quote/semicolon style; 2-space indent.
- No new dependencies (`xlsx`, `jspdf`, `date-fns`, `@tanstack/react-query` already installed).
- Prisma stays 5.22; schema uses `@db.ObjectId` refs and `Float` money rounded to 2dp.
- `scripts/` stays excluded from `next build` (`tsconfig.json`).
- Every `/api/meralco/*` route calls `hasAdminAccess()` itself because `middleware.ts:29-32` bypasses all `/api/*`.
- Add `/meralco` to `middleware.ts` restrictedPaths; sidebar item `adminOnly: true`.
- Required-relation `include` must use a non-empty filter or be omitted; delete journal children explicitly before parents.
- Dates use explicit `+08:00` instants (Manila); `@db.Date` truncates in UTC.
- `.env` now exists but the dev server that failed must be restarted after schema/env changes.

## Review Focus

- Duplicate submission of the same `(accountNo, billingMonth, billingYear)` → 409 and no second JE (Task 3).
- Unbalanced bill/payment JE (Σdebit ≠ Σcredit, tolerance 0.01) → rejected before write (Task 2, Task 3/4).
- EMPLOYEE hitting `POST /api/meralco/bills` or `/api/meralco/payments` directly → 403 (Task 3, Task 4).
- `branchId=all` vs a specific branch → correct rows; a bill's branchId is copied to its JE (Task 3, Task 6).
- VOID → reversing POSTED JE, original JE preserved; orphaned `JournalLine` never produced (Task 4).
- Month boundary at Manila midnight (`YYYY-MM-01T00:00:00+08:00`) → no off-by-one in reports (Task 2).

---

### Task 1: Prisma models + schema sync

**Files:**
- Modify: `prisma/schema.prisma` (add `MeralcoBill`, `MeralcoPayment`, back-refs on `JournalEntry` and `Branch`)

**Interfaces:**
- Produces: `prisma.meralcoBill`, `prisma.meralcoPayment` with relations `payments`, `journalEntry`, `branch`.

- [ ] **Step 1: Add the two models and back-references**

Follow §5.1 of the spec exactly: field names, `@@unique([accountNo, billingMonth, billingYear])`, the four indexes, optional `journalEntryId`/`branchId`, `@@map("meralco_bills")` / `@@map("meralco_payments")`. Add `meralcoBills MeralcoBill[]` and `meralcoPayments MeralcoPayment[]` to `JournalEntry`, `meralcoBills MeralcoBill[]` to `Branch`.

- [ ] **Step 2: Validate and generate**

Run: `npx prisma validate && npx prisma generate`
Expected: both exit 0; generated client exposes `meralcoBill` / `meralcoPayment`.

- [ ] **Step 3: Push schema to the configured database**

Run: `npm run db:push`
Expected: exit 0, new collections created, no data loss. (Operator step; never added to build.)

- [ ] **Step 4: Commit**

`git add prisma/schema.prisma && git commit -m "feat: add Meralco bill and payment models"`

### Task 2: Billing helpers + assert-based checks

**Files:**
- Create: `lib/meralco-billing.ts`
- Create: `scripts/check-meralco-helpers.ts`

**Interfaces:**
- Produces:
  - `generateMeralcoBillNo(year: number, month: number, sequence: number): string` → `MER-YYYYMM-NNNN`
  - `getNextMeralcoBillSequence(year: number, month: number): Promise<number>`
  - `generateMeralcoPaymentNo(date: Date, sequence: number): string` → `MERPAY-YYYYMMDD-NNNN`
  - `getNextMeralcoPaymentSequence(date: Date): Promise<number>`
  - `getMeralcoExpenseAccount()`, `getAccountsPayableAccount()`, `getCashAccount(): Promise<string>` (codes 5261 / 2100 / 1110)
  - `roundMoney(value: number): number`, `assertBalanced(lines: Array<{ debit: number; credit: number }>): void`
  - `getManilaMonthRange(year: number, month: number): { start: Date; end: Date }`

- [ ] **Step 1: Write failing checks for pure helpers**

In `scripts/check-meralco-helpers.ts`, assert: `generateMeralcoBillNo(2026, 12, 7) === 'MER-202612-0007'`; `generateMeralcoPaymentNo(new Date('2026-12-08T00:00:00+08:00'), 3) === 'MERPAY-20261208-0003'`; `roundMoney(12.345) === 12.35`; `assertBalanced([{debit:10,credit:0},{debit:0,credit:10}])` does not throw and a 10/9.99 pair throws; `getManilaMonthRange(2026, 12).start.toISOString()` starts with `2026-11-30T16:00:00`.

- [ ] **Step 2: Run checks to verify they fail**

Run: `npx tsx scripts/check-meralco-helpers.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement `lib/meralco-billing.ts`**

Mirror `lib/water-billing.ts`: sequence helpers use `findFirst({ where: { billNo: { startsWith: prefix } }, orderBy: { billNo: 'desc' } })`; account helpers query `account.findFirst({ where: { code } })` and throw a clear error when missing. Use `new Date(`${y}-${pad(m)}-01T00:00:00+08:00`)` for ranges; `Math.round(v * 100) / 100` for money; 0.01 epsilon in `assertBalanced`.

- [ ] **Step 4: Run checks to verify they pass**

Run: `npx tsx scripts/check-meralco-helpers.ts`
Expected: PASS with `OK: Meralco helpers`.

- [ ] **Step 5: Commit**

`git add lib/meralco-billing.ts scripts/check-meralco-helpers.ts && git commit -m "feat: add Meralco billing helpers and checks"`

### Task 3: Bills API (list + create with journal posting)

**Files:**
- Create: `app/api/meralco/bills/route.ts`

**Interfaces:**
- Consumes: Task 2 helpers, `prisma`, `hasAdminAccess`, `retryableTransaction`.
- Produces: `GET /api/meralco/bills?status=&month=&year=&accountNo=&branchId=&limit=` → array of bills with `payments` and `journalEntry.lines`; `POST` body `{ accountNo, billingMonth, billingYear, kwh?, totalAmount, dueDate, statementDate?, branchId?, notes? }` → `{ message, bill }` (201) or 409 on duplicate.

- [ ] **Step 1: Implement GET with auth, filters, and limit cap**

`const role = (await cookies()).get('userRole')?.value; if (!hasAdminAccess(role ?? '')) return 403`. Build `where` with non-empty filters; `branchId` omitted when absent or `'all'`; cap `limit` at 100; `include: { payments: { orderBy: { paymentDate: 'asc' } }, journalEntry: { include: { lines: true } } }`; `orderBy: [{ billingYear: 'desc' }, { billingMonth: 'desc' }]`.

- [ ] **Step 2: Implement POST with duplicate guard and balanced JE**

Validate required fields and `totalAmount > 0`. Pre-check existing bill for `(accountNo, billingMonth, billingYear)` → 409. Compute sequence **outside** the transaction. Inside one `retryableTransaction`: create bill, build lines `Debit 5261 / Credit 2100` using Task 2 helpers + `assertBalanced`, `roundMoney`, create `JournalEntry` (`reference: MER-BILL-<billNo>`, `status: 'POSTED'`, `branchId: bill.branchId`), then update `bill.journalEntryId`. Catch `P2002` → 409.

- [ ] **Step 3: Verify type-check and route smoke**

Run: `npx tsc --noEmit --skipLibCheck && npx eslint "app/api/meralco/**/*.ts"`
Expected: no output. Then restart dev server (`npm run dev`) and, with ADMIN cookies, `GET /api/meralco/bills` returns `[]`; with EMPLOYEE cookies, `POST` returns 403.

- [ ] **Step 4: Commit**

`git add app/api/meralco/bills/route.ts && git commit -m "feat: add Meralco bills API with GAAP posting"`

### Task 4: Bill detail, payment APIs, and void/reversal

**Files:**
- Create: `app/api/meralco/bills/[id]/route.ts`
- Create: `app/api/meralco/payments/route.ts`
- Create: `app/api/meralco/payments/[id]/route.ts`

**Interfaces:**
- Consumes: Task 2/3 helpers and `prisma`.
- Produces: GET/PATCH/DELETE on bills; GET/POST on payments; GET/DELETE on payment detail. Payment POST body `{ billId, amount, paymentDate, paymentMethod, referenceNo?, notes?, branchId? }`.

- [ ] **Step 1: Bill detail route**

GET includes account/journal lines/payments. PATCH: allow non-posted field edits; status `VOID` requires a reversing JE (swap each line's debit/credit, new POSTED JE, `reference: MER-VOID-<billNo>`), original JE preserved, bill `status: 'VOID'`. DELETE: only when no posted JE/payment; explicitly `journalLine.deleteMany({ where: { entryId } })` then `journalEntry.delete()`.

- [ ] **Step 2: Payment routes**

POST: auth, validate `amount > 0`, bill exists and status not `VOID`/`PAID`, cap at `bill.balance`, compute payment sequence outside transaction; in one `retryableTransaction` create payment, build `Debit 1110 / Credit 2100` lines, `assertBalanced`, create JE, update `bill.amountPaid/balance/status` and `payment.journalEntryId`. Payment `[id]` DELETE: void JE, delete payment, recompute bill totals in a transaction. All routes require `hasAdminAccess()`.

- [ ] **Step 3: Verify accounting edge cases**

Run: `npx tsc --noEmit --skipLibCheck && npx eslint "app/api/meralco/**/*.ts"` → no output. Then with ADMIN cookies: create a bill, pay half (status PARTIAL, balanced JE), pay rest (PAID), void a fresh bill (original JE still POSTED + reversal JE), and confirm `GET /api/accounting/journal?reference=MER-BILL-...` finds it.

- [ ] **Step 4: Commit**

`git add app/api/meralco && git commit -m "feat: add Meralco bill detail, payments, and void reversal"`

### Task 5: Hooks and query keys

**Files:**
- Modify: `lib/query-keys.ts` (add `meralco` factory: `bills`, `payments` with `all/lists/list/details/detail`)
- Create: `hooks/use-meralco.ts` with `MeralcoBill` / `MeralcoPayment` types and hooks `useMeralcoBills`, `useMeralcoBill`, `useCreateMeralcoBill`, `useUpdateMeralcoBill`, `useDeleteMeralcoBill`, `useMeralcoPayments`, `useCreateMeralcoPayment`, `useDeleteMeralcoPayment`; each mutation invalidates both factories.

**Interfaces:**
- Consumes: Task 3/4 API shapes.
- Produces: hooks imported by Task 6 page.

- [ ] **Step 1: Add query keys and hooks**

Follow `hooks/use-water.ts` + `lib/query-keys.ts:171-211` exactly (`fetch` → throw on `!res.ok` → `json()`; `useMutation` + `queryClient.invalidateQueries`).

- [ ] **Step 2: Verify**

Run: `npx tsc --noEmit --skipLibCheck && npm run lint` → no output.

- [ ] **Step 3: Commit**

`git add lib/query-keys.ts hooks/use-meralco.ts && git commit -m "feat: add Meralco React Query hooks"`

### Task 6: Navigation, middleware, and the /meralco page

**Files:**
- Modify: `app/(dashboard)/layout.tsx` (single nav item `{ href: '/meralco', label: 'Meralco Bill', icon: Zap, adminOnly: true }`)
- Modify: `middleware.ts` (add `'/meralco'` to restrictedPaths)
- Create: `app/(dashboard)/meralco/page.tsx`

**Interfaces:**
- Consumes: Task 5 hooks; Water bills page export pattern.

- [ ] **Step 1: Add sidebar item and route restriction**

No `subItems` in v1 so one click opens the page. No new open-state booleans needed.

- [ ] **Step 2: Build the page**

Copy `app/(dashboard)/water/bills/page.tsx` structure: empty month/year = All Billing summary bar; search + month/year/status filters; table with Bill No, Account, Period, kWh, Amount, Paid, Balance, payment date/mode/reference, Status, Actions; Add Bill dialog; Record Payment dialog; Excel and PDF export using `XLSX.utils.json_to_sheet` and `jsPDF` legal-landscape with `fitText`, right-aligned numerics, TOTAL row; dark-mode classes; `overflow-x-auto`.

- [ ] **Step 3: Verify UI and RBAC**

Run: `npx tsc --noEmit --skipLibCheck && npm run lint && npm run build` → build passes and lists `/meralco`. In browser: ADMIN clicks sidebar → page opens with all bills; EMPLOYEE → redirected to `/dashboard`; direct API calls still 403.

- [ ] **Step 4: Commit**

`git add "app/(dashboard)/layout.tsx" middleware.ts "app/(dashboard)/meralco" && git commit -m "feat: add Meralco Bill sidebar and bills page"`

### Task 7: Whole-feature verification

**Files:**
- Create: `scripts/self-check-meralco.ts`

**Interfaces:**
- Consumes: Task 1 models.

- [ ] **Step 1: Write the data integrity self-check**

Assert: unique `billNo`; every bill with a JE has ≥2 lines and `|Σdebit − Σcredit| < 0.01`; JE `branchId === bill.branchId`; `journalLine.count({ where: { entry: null } }) === 0`. Print `OK: N Meralco bills balanced`.

- [ ] **Step 2: Confirm the live COA gate, then run all gates in order**

Before any posting test, confirm accounts `5261` (Electricity), `2100` (Accounts Payable) and `1110` (Cash on Hand) exist and are active in the live COA; if any is missing, stop and ask the human rather than guessing a code.

Run: `npx tsx scripts/check-meralco-helpers.ts && npx prisma validate && npx tsc --noEmit --skipLibCheck && npm run lint && npm run build && npx tsx scripts/self-check-meralco.ts`
Expected: all exit 0; build lists `/meralco`; self-check passes on the seeded DB.

- [ ] **Step 3: Commit**

`git add scripts/self-check-meralco.ts && git commit -m "test: add Meralco integrity self-check"`
