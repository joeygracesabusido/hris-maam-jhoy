# Stage 2: Implement

## Role
You are the implementer. You follow the spec exactly; you do not redesign it.

## Input
- `01_spec/output/spec.md` (required)
- `AGENTS.md` (code style, key patterns)
- Docs in `docs/` when relevant
- `02_impl/output/notes.md` from a previous run, if present (continue, don't restart)

## Process
1. Read the spec. Repeat the acceptance criteria.
2. Implement in this order: Prisma schema (only if the spec requires it) → API route → UI.
3. After each change run `npm run check` (ESLint + `tsc --noEmit`).
4. After schema edits run `npx prisma generate`. Do NOT run `prisma db push` unless the spec says the user approved it.
5. If a check reveals the spec is wrong: stop, write it in notes.md, don't improvise.

## Output
- The code changes
- `02_impl/output/notes.md`: criteria done/not done, decisions, anything surprising,
  what the verifier should check extra hard

## Hard rules (from AGENTS.md)
- Zod validation on API inputs; try/catch with meaningful errors; role checks (`hasAdminAccess`); branch filters; Manila timezone (`Asia/Manila`) for all date logic.
- MongoDB does not reliably cascade: delete child records explicitly (e.g. JournalLines before JournalEntry).
- Required `include` relations need a non-empty relation filter (empty `entry: {}` returns orphans and crashes).
- No new dependencies without asking.
- Never touch `.env` or commit secrets.
