# lib/ - Shared Logic Room

**Last updated**: 2026-12-08

## 1. Room Definition

**Persona**: TypeScript business-logic engineer (payroll, accounting, billing).
**Objective**: Change shared logic safely so every caller keeps working.

## 2. Token Budget

| Task | Load | Skip |
|------|------|------|
| Payroll calculation | `lib/payroll.ts`, `lib/holidays.ts`, `lib/late-computation.ts`, the payroll API route | `flutter_app/`, `components/`, water and asset code |
| Accounting/billing | `lib/water-billing.ts`, `lib/cusa-billing.ts`, `lib/meralco-billing.ts`, the related route | payroll internals, UI |
| Auth/permissions | `lib/auth.ts`, `lib/auth-helpers.ts`, `lib/password.ts`, `middleware.ts` | billing modules |
| Prisma access | `lib/prisma.ts`, `lib/prisma-transaction.ts` | domain logic |
| Branch selection | `lib/branch-context.tsx` | everything else |

## 3. Local Map

```
lib/
├── prisma.ts, prisma-transaction.ts        # DB client + transaction helper
├── auth.ts, auth-helpers.ts, password.ts   # cookie auth + RBAC helpers
├── branch-context.tsx                     # branch provider + cookie
├── payroll.ts, holidays.ts, late-computation.ts, leave-credits.ts
├── water-billing.ts, cusa-billing.ts, meralco-billing.ts, meralco-validation.ts
├── depreciation.ts, query-keys.ts, api-client.ts, redis.ts, utils.ts
types/index.ts                             # shared interfaces
```

## 4. The Process

1. **Source** - find every caller: `grep -r "<symbol>" app lib hooks components`
2. **Plan** - list the callers and what each expects (signature, return shape)
3. **Execute** - change the shared function once, then fix all callers
4. **Refine** - `npm run check`; exercise the affected page with `npm run dev`

## 5. What Good Looks Like

- All callers updated in the same change; `tsc --noEmit` clean
- Pure computation separated from I/O
- Money rounding is explicit; dates use `Asia/Manila`

## 6. Constraints

- Don't add a dependency; stdlib + existing packages only.
- Don't import React or Next into pure logic modules unless that is already the pattern.
- Don't change a public function signature without updating every caller.

## 7. Skills Available in This Room

- `philippine-hris-payroll-development` (project skill in `skills/`)

## 8. MCP Servers Available in This Room

None configured.

## 9. Hard Rules

- **Never leave a caller behind.** A changed signature with stale callers compiles by accident (`any`) and crashes at runtime.
- **Never mix branch data.** Functions that query branch-scoped models must receive and apply `branchId`.
- **Never round money implicitly.** Use the rounding already established in the module; a float cent error becomes a wrong journal entry.
