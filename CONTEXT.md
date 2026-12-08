# CONTEXT.md

**Last updated**: 2026-12-08

## The Silo Rule

HRIS Philippines is siloed by work type. Read only the target room's CONTEXT.md.
Never load files from Room A while working in Room B.
AGENTS.md is always loaded. Each room's CONTEXT.md defines its own load/skip budget.

## Intent → Room Routing

| If the user wants to... | Go to | Context file |
|-------------------------|-------|--------------|
| add or change a page, form or UI flow | `app/` | `app/CONTEXT.md` |
| add or change an API route | `app/` | `app/CONTEXT.md` |
| change shared logic (payroll, billing, auth) | `lib/` | `lib/CONTEXT.md` |
| change a data model or query | `prisma/` | `prisma/CONTEXT.md` |
| run or write a data fix / maintenance script | `scripts/` | `scripts/CONTEXT.md` |
| check accounting/payroll rules or plans | `docs/` | `docs/CONTEXT.md` |
| start a new feature, change or bug fix | `01_spec/` | `01_spec/CONTEXT.md` |
| implement an approved spec | `02_impl/` | `02_impl/CONTEXT.md` |
| test, review or audit work | `03_verify/` | `03_verify/CONTEXT.md` |

## First Move (SOP)

1. **Identify intent** - match the request to the routing table
2. **Teleport** - read only the target room's CONTEXT.md
3. **Execute** - follow that room's process and hard rules exactly
4. **Self-check** - run the room's verification commands, then `.icm/self-eval.md`, before saying done
