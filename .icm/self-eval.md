# Self-Evaluation Rubric

Run before any "done" statement on a significant task (multi-room, shared types, commit/handoff, or the user asks "is this ready?").

## 1. Correctness

5 - `npm run check` passes (0 errors), build succeeds if touched, changed flow verified in the dev server.
4 - Passes with pre-existing warnings not introduced by this task.
3 - Primary criterion verified; minor pre-existing failures unrelated to this task.
2 - Compiles but introduces new warnings or an unverified acceptance criterion.
1 - `tsc`/lint fails, or the feature does not work.

Evidence: lint/tsc output, and how you verified the flow.

## 2. Scope Discipline

5 - Only files the task required were changed.
4 - One small unrelated cleanup, noted.
3 - Minor scope creep, all inside the correct room.
2 - Touched files outside the target room without justification.
1 - Large unrelated changes across rooms.

Evidence: list of modified files and why each was necessary.

## 3. Context Adherence

5 - Followed the room's CONTEXT.md exactly, process steps in order.
4 - One justified deviation, stated explicitly.
3 - Skipped one non-critical step.
2 - Used the wrong room's context or read outside the token budget.
1 - No CONTEXT.md read at all.

Evidence: which CONTEXT.md was loaded, which steps followed.

## 4. Output Quality

5 - Meets every "What Good Looks Like" bar in the room's CONTEXT.md.
4 - Meets most, one minor gap noted.
3 - Meets the primary bar, secondary gaps noted.
2 - Works but misses stated quality bars.
1 - Incomplete or broken.

Evidence: cross-reference each quality bar.

## 5. Hard Rule Compliance

5 - No hard rules violated.
3 - All respected; one borderline judgment call noted.
1 - Any hard rule violated = BLOCKING FAILURE regardless of total.

Evidence: which hard rules applied and that each was followed.

## Scoring

| Total (out of 25) | Verdict | Action |
|-------------------|---------|--------|
| 23-25 | DONE | Ready to commit or hand off |
| 18-22 | DONE WITH NOTES | Document gaps in the commit message |
| 13-17 | NOT DONE | Fix the lowest-scoring dimension first |
| Below 13 | RESTART | Clear context, start fresh |

## Self-report format

```
Self-evaluation for: [task]
Correctness:       [N]/5 - [evidence]
Scope Discipline:  [N]/5 - [evidence]
Context Adherence: [N]/5 - [evidence]
Output Quality:    [N]/5 - [evidence]
Hard Rules:        [N]/5 - [evidence]
Total: [N]/25 - Verdict: DONE / DONE WITH NOTES / NOT DONE / RESTART
```

## Two failures = clear

Two consecutive failed attempts at the same problem: clear the context and restart with a clean problem statement, instead of piling on failed reasoning.
