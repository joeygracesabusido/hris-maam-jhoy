# docs/ - Reference Room

**Last updated**: 2026-12-08

## 1. Room Definition

**Persona**: Domain reader - Philippine accounting and payroll standards specialist.
**Objective**: Answer questions from the written standards, and add docs without duplicating them.

## 2. Token Budget

| Task | Load | Skip |
|------|------|------|
| Accounting rule question | `docs/accounting-standards.md` | payroll standards, `plans/` |
| Payroll rule question | `docs/payroll-standards.md` | accounting standards, `plans/` |
| Holiday system question | `docs/HOLIDAY_SYSTEM_IMPLEMENTATION.md` | `plans/` |
| Past design decision | `docs/plans/`, `docs/superpowers/` | the aggregate standards docs |
| Write a new doc | the closest existing doc for format + naming | unrelated docs |

## 3. Local Map

```
docs/
├── accounting-standards.md           # GAAP/accounting rules for this app
├── payroll-standards.md              # Philippine payroll rules
├── HOLIDAY_SYSTEM_IMPLEMENTATION.md
├── schema_additions_ar_ap.prisma
├── plans/                            # dated design/plan docs
├── superpowers/                      # plans and specs from superpowers sessions
├── leave-credits/
└── time-logs/
```

## 4. The Process

1. **Source** - read the relevant standards doc; cite section names when answering
2. **Plan** - decide whether the question is answered by a doc or needs code cross-check
3. **Execute** - answer or write the doc; if code contradicts a standard, flag it
4. **Refine** - cross-check a money/date rule against the implementing module under `lib/` or `app/api/`

## 5. What Good Looks Like

- Answer cites the doc and, when relevant, the module that implements it
- New docs follow the existing naming (kebab-case, topic-focused) and live in the right subfolder
- Standards docs stay the single place a rule is written

## 6. Constraints

- Don't duplicate a rule across multiple docs; link instead.
- Don't put per-run notes here; that's `01_spec/`-`03_verify/` output or `docs/plans/` archives.
- Don't rewrite a standards doc to match a bug; fix the bug or flag the discrepancy.

## 7. Skills Available in This Room

- `philippine-hris-payroll-development` (project skill in `skills/`)

## 8. MCP Servers Available in This Room

None configured.

## 9. Hard Rules

- **Never silently change a standard to match the code.** If they disagree, report it; a quietly edited standard hides a real bug.
- **Never answer a payroll/accounting rule from memory alone.** Cite the doc or the implementing module.
