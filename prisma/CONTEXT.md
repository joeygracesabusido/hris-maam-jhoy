# prisma/ - Data Model Room

**Last updated**: 2026-12-08

## 1. Room Definition

**Persona**: Prisma / MongoDB data engineer.
**Objective**: Change models and queries without corrupting the shared database.

## 2. Token Budget

| Task | Load | Skip |
|------|------|------|
| Add a model or field | `prisma/schema.prisma` (the model + relations), one API route that uses it | UI, `flutter_app/` |
| Fix a query bug | the API route, `lib/prisma.ts`, the related model | payroll math |
| Backfill data | the script in `scripts/`, the model | pages, `components/` |
| Seed change | `prisma/seed.ts`, the schema | API routes |

## 3. Local Map

```
prisma/
├── schema.prisma   # source of truth for every model
└── seed.ts         # sample-data seeder
```

## 4. The Process

1. **Source** - read the model and its relations in `schema.prisma`; find the routes using it
2. **Plan** - decide indexes, relation changes and what existing data would break
3. **Execute** - edit schema, `npx prisma generate`, update the affected routes; do NOT `db push` without approval
4. **Refine** - `npm run check`; if approved, `npm run db:push`; verify with a `check-*.ts` script in `scripts/`

## 5. What Good Looks Like

- Schema change compiles (`npx prisma generate` + `tsc --noEmit`)
- New query paths are covered by an index when the collection is large
- Back-references added for every new relation
- No orphaned records possible after deletes (children deleted explicitly)

## 6. Constraints

- Don't run `prisma db push` or write scripts against the shared DB without explicit approval.
- Don't hand-edit migrations; there are none - `db push` is the workflow.
- Don't remove fields still referenced by scripts or API routes.

## 7. Skills Available in This Room

None specific; use the stage rooms for process.

## 8. MCP Servers Available in This Room

None configured.

## 9. Hard Rules

- **Never `db push` unasked.** It writes to the real MongoDB and can drop data. Ask first, then run.
- **Never rely on MongoDB cascade.** `onDelete: Cascade` does not reliably fire in Prisma's MongoDB connector; delete children explicitly.
- **Never use an empty relation filter.** `where: { entry: {} }` returns orphans and crashes `include` on required relations; use a non-empty filter.
