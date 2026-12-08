# ICM Manifest

Generated: 2026-12-08
Builder: icm-builder (universal edition, cloned to %TEMP%\opencode\icm-builder-skill)

## Managed files

- `AGENTS.md` - root source of truth (`<!-- icm:managed -->`)
- `CONTEXT.md` - root routing + First Move SOP
- `app/CONTEXT.md` - room: Next.js pages, API routes, UI
- `lib/CONTEXT.md` - room: shared logic (payroll, billing, auth)
- `prisma/CONTEXT.md` - room: data models and queries
- `scripts/CONTEXT.md` - room: ops/data-fix scripts
- `docs/CONTEXT.md` - room: reference standards and plans
- `01_spec/CONTEXT.md` - stage: spec
- `02_impl/CONTEXT.md` - stage: implement
- `03_verify/CONTEXT.md` - stage: verify
- `.icm/self-eval.md` - 5-dimension rubric
- `CLAUDE.md` - generated copy of AGENTS.md (Claude Code)
- `GEMINI.md` - generated copy of AGENTS.md (Gemini CLI)
- `docs/agent-history.md` - archive of the pre-ICM AGENTS.md / CLAUDE.md / GEMINI.md (not regenerated)

## Scan snapshot

- Project: HRIS Philippines (`hris-philippines`) - HR/payroll/accounting for Philippine labor law
- Stack: Next.js 14 (App Router), React 18, TypeScript, MongoDB via Prisma, Tailwind + shadcn/ui, xlsx, face-api.js
- Package manager: npm
- Commands: dev=`next dev` test=none build=`next build` lint=`next lint` check=`npm run lint && tsc --noEmit`
- Layout: single repo (no monorepo config)
- Candidate rooms: app/ (164 files), components/ (23), docs/ (36), hooks/ (18), lib/ (20), prisma/ (2), scripts/ (37), types/ (1), tests/ (0), flutter_app/ (14)
- Existing agent context: AGENTS.md, CLAUDE.md, GEMINI.md, opencode.json, .claude/, .opencode/
- Could NOT determine: intended MCP servers (none configured), test strategy (no test framework)

## Tools configured for

- Claude Code: `CLAUDE.md`
- Gemini CLI: `GEMINI.md`
- OpenCode / Codex / Jules / Amp: `AGENTS.md` (native)

## Update procedure

1. Edit `AGENTS.md` or a room `CONTEXT.md` (never the generated copies).
2. Re-run icm-builder UPDATE mode (or ask the agent: "update the ICM workspace").
3. Regenerate `CLAUDE.md` and `GEMINI.md` from `AGENTS.md`.
4. Refresh this manifest with today's date.
