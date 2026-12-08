# app/ - Next.js App Router Room

**Last updated**: 2026-12-08

## 1. Room Definition

**Persona**: Next.js 14 App Router / TypeScript engineer.
**Objective**: Add or change pages, forms and API routes without breaking auth, branch isolation or accounting invariants.

## 2. Token Budget

| Task | Load | Skip |
|------|------|------|
| Add/edit a dashboard page | the module folder under `app/(dashboard)/`, `components/ui/`, `hooks/use-<module>.ts` | `flutter_app/`, `scripts/`, `docs/` |
| Add/edit an API route | the route folder, `lib/prisma.ts`, `lib/auth-helpers.ts`, the matching hook | `app/(auth)/`, `components/`, `flutter_app/` |
| Auth/login change | `app/(auth)/`, `middleware.ts`, `lib/auth.ts`, `lib/auth-helpers.ts` | accounting and billing modules |
| Branch-aware feature | `lib/branch-context.tsx`, `components/branch-selector.tsx`, the related API route | payroll internals |
| Fix a UI bug | only the page and component involved | API routes, `prisma/` |

## 3. Local Map

```
app/
├── (auth)/        # login, register
├── (dashboard)/   # authenticated modules: employees, payroll, time-logs, accounting, water, assets, ...
├── api/           # route handlers, mirrored module structure
├── layout.tsx
└── page.tsx
components/        # shared UI; ui/ = shadcn
hooks/             # React Query hooks per module
middleware.ts      # route protection + role redirects
```

## 4. The Process

1. **Source** - read the target module's page/route and the hook it uses
2. **Plan** - decide server vs client component, which hook, which API route, RBAC/branch/timezone impact
3. **Execute** - edit API route first, then hook, then page; reuse `components/ui/`
4. **Refine** - `npm run check`; `npm run dev` and walk the changed flow; check with the EMPLOYEE role what it can see

## 5. What Good Looks Like

- `npm run check` passes with zero new errors
- Every new API route validates input with Zod, wraps in try/catch, checks role
- Branch-scoped queries filter by `branchId` (and handle `all`)
- Dates computed in `Asia/Manila`
- No new dependency unless asked
- Page reuses existing shadcn components

## 6. Constraints

- Don't add UI libraries; shadcn/ui + lucide-react only.
- Don't put business logic in page components; it goes in `lib/` or the API route.
- Don't rely on middleware alone for authorization.

## 7. Skills Available in This Room

- `nextjs-development` (project skill in `skills/`)

## 8. MCP Servers Available in This Room

None configured.

## 9. Hard Rules

- **Never trust the sidebar for security.** Hiding a menu item does not block access; without a server-side role check an EMPLOYEE can hit the API. Check role in every admin route.
- **Never skip the branch filter.** Unfiltered accounting queries mix branches and corrupt reports. Filter by `branchId` or explicitly handle `all`.
- **Never use server-local time for business dates.** Payroll and time-log cutoffs must use `Asia/Manila`, or employees get wrong pay.
