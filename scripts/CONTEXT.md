# scripts/ - Ops Scripts Room

**Last updated**: 2026-12-08

## 1. Room Definition

**Persona**: Data-ops engineer for a production HRIS.
**Objective**: Run or write one-off data fixes safely against the real MongoDB.

## 2. Token Budget

| Task | Load | Skip |
|------|------|------|
| Fix a data issue | the target script, the related Prisma model, a `check-*.ts` sibling | `app/` UI, `flutter_app/` |
| Write a new script | `lib/prisma.ts`, one existing similar script | `components/`, `hooks/` |
| Investigate DB state | `query-db.ts`, `list-collections.ts`, the schema | everything else |

## 3. Local Map

```
scripts/
├── check-*.ts      # read-only diagnostics
├── fix-*.ts        # write fixes - review before running
├── backfill-*.ts   # data migrations
├── verify-*.ts     # post-fix verification
├── query-db.ts, list-collections.ts
└── seed-coa.ts, run-leave-accrual.ts, link-users-to-employees.ts  # npm script entrypoints
```

## 4. The Process

1. **Source** - read the script fully; note whether it writes
2. **Plan** - write a `check-*.ts` first that shows the bad records and expected state
3. **Execute** - write the fix; print each record before changing it; wrap batches in a transaction where possible
4. **Refine** - run the fix, then the verify script; compare before/after counts

## 5. What Good Looks Like

- A check script proves the problem before and the fix after
- Every write is logged with record id and old → new value
- Script is re-runnable (idempotent) or clearly marked one-shot
- No `.env` secrets printed

## 6. Constraints

- Don't run a `fix-*` script you haven't read.
- Don't write to the DB without showing the user what will change first.
- Don't hardcode ids, credentials or connection strings in a script.

## 7. Skills Available in This Room

None specific; use the stage rooms for process.

## 8. MCP Servers Available in This Room

None configured.

## 9. Hard Rules

- **Never run a destructive script without a backup or a dry run.** A wrong `deleteMany` on the shared DB is unrecoverable.
- **Never commit a script that prints secrets.** `.env` values end up in logs and history.
- **Never trust script output blindly.** Verify with an independent `check-*.ts` query.
