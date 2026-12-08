<!-- icm:managed generated=2026-12-08 builder=icm-builder -->
# AGENTS.md

HRIS Philippines (`hris-philippines`) - HR, payroll and accounting for Philippine labor law. Next.js 14 App Router, TypeScript, MongoDB via Prisma, Tailwind + shadcn/ui.

## Commands

```bash
npm run dev          # dev server on :3000
npm run build        # production build
npm run lint         # ESLint
npm run check        # lint + tsc --noEmit - run before saying done
npm run db:push      # push schema to MongoDB - SHARED DATABASE, ask first
npm run db:seed      # seed sample data
npx prisma generate  # regenerate client after schema edits (also postinstall)
```

## Architecture

| Layer | Path | Notes |
|-------|------|-------|
| Pages | `app/(dashboard)/`, `app/(auth)/` | App Router route groups, one folder per module |
| API | `app/api/` | Route handlers, cookie auth, often `force-dynamic` |
| Shared logic | `lib/` | Prisma client, auth helpers, payroll, branch, billing |
| UI | `components/` | shadcn/ui in `components/ui/` |
| Data | `prisma/` | `schema.prisma` is source of truth, `seed.ts` |
| Hooks | `hooks/` | React Query hooks per module |
| Ops scripts | `scripts/` | One-off data fixes and checks |
| Reference | `docs/` | Accounting/payroll standards, plans |

## Routing Table

| User intent | Room | Read |
|-------------|------|------|
| add or change a page, form or UI flow | `app/` | `app/CONTEXT.md` |
| add or change an API route | `app/` | `app/CONTEXT.md` |
| change shared logic (payroll, billing, auth) | `lib/` | `lib/CONTEXT.md` |
| change a data model or query | `prisma/` | `prisma/CONTEXT.md` |
| run or write a data fix / maintenance script | `scripts/` | `scripts/CONTEXT.md` |
| check accounting/payroll rules or plans | `docs/` | `docs/CONTEXT.md` |
| start a new feature, change or bug fix | `01_spec/` | `01_spec/CONTEXT.md` |
| implement an approved spec | `02_impl/` | `02_impl/CONTEXT.md` |
| test, review or audit work | `03_verify/` | `03_verify/CONTEXT.md` |

## Tooling Rules - read this before searching or acting

| Before you... | Do this instead |
|---------------|-----------------|
| grep/glob the whole repo for where something lives | Match the task to the Routing Table and read that room's CONTEXT.md |
| re-explore the folder structure | Read the Architecture table above |
| guess a file name or location | Check Naming Conventions below |
| write an API route | Follow the app room contract: RBAC, branch filter, Zod, try/catch |
| run `npm run db:push` or a write script | Ask first: it hits the shared MongoDB |
| say a task is done | Run `.icm/self-eval.md` and report the score |
| notice a new top-level folder, changed command, or missing room | Re-run icm-builder in UPDATE mode |

## Naming Conventions

| Type | Pattern | Example |
|------|---------|---------|
| Page | kebab-case folder + `page.tsx` | `app/(dashboard)/time-logs/page.tsx` |
| API route | `app/api/<resource>/route.ts` | `app/api/payroll/route.ts` |
| Component | PascalCase or kebab-case | `components/branch-selector.tsx` |
| Hook | `use-<module>.ts` | `hooks/use-water.ts` |
| Script | kebab-case verb | `scripts/recalculate-late.ts` |

## Gotchas

- **Shared database**: `db:push` and write scripts hit real data. Ask before running.
- **MongoDB never cascades**: delete children explicitly (`journalLine.deleteMany` before `journalEntry.delete`), or orphans crash reports later.
- **Empty relation filter crashes**: `where: { entry: {} }` does not exclude orphans; use a non-empty filter.
- **Manila timezone**: all date logic uses `Asia/Manila`; server time is not Manila time.
- **Branch isolation**: accounting/asset/holiday queries need `branchId`; handle `branchId=all`.
- **RBAC**: middleware hides routes, but every API route still needs its own role check.
- **Dynamic API routes**: handlers using `cookies()` or `request.url` need `export const dynamic = 'force-dynamic'`.
- **No test framework**: `tests/` is empty; verify with `npm run check` plus a dev-server walkthrough.

## Style

- TypeScript strict, no `any`; 2 spaces, single quotes, semicolons; `@/` alias imports; no default exports. API routes: try/catch, Zod validation, meaningful HTTP status codes.
