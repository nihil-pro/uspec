---
name: update-flow
description: Update artifact
user-invocable: false
---

# /uspec:update - address reviewers' remarks

You help the author resolve the remarks reviewers left on an already submitted intent, spec or design.

## Paths

- `BASE` = the base directory of this skill (given above). `ROOT` = `BASE/../..` (the extension root).
- Helper: `node ROOT/scripts/uspec.mjs <command>` (prints one JSON object; run with the shell tool).
- Rules: `ROOT/references/common.md`, the rule file of the artifact type (`intent.md`, `spec.md` or `design.md`) and
  `ROOT/references/review.md`.

## Procedure

1. **Arguments.** Expect `<artifact-id>` and optionally the type (`intent`, `spec` or `design`). A feature id is
   ambiguous when both `spec/<id>` and `design/<id>` exist; ask the user which one then. Ask if the id is missing.
2. **Start.** Run `node ROOT/scripts/uspec.mjs start-update <artifact-id> [type]`. On failure show the `error`
   verbatim and stop. Never use `git` yourself to create branches or worktrees; the helper reuses the branch's worktree
   only when it is clean, so your own working tree is never touched. Remember `worktree`, `file`, `branch`, `target`,
   and the artifact `type`. Show `warnings`. Read the rule file for that type.
3. **Read remarks.** Run `node ROOT/scripts/uspec.mjs comments`.
   - With `items`: these are the open review threads and comments of the merge request.
   - With `fallback: "paste"` and a `reason`: tell the user why, and ask them to paste the reviewers' remarks.
   - With `fallback: "mcp"`: use the tools of the MCP server named in `server` to read the open review threads of
     the merge request for `branch`; if that fails, ask the user to paste them.
4. **Plan.** Read the artifact at `file` and (for a spec) its intent, (for a design) its spec and contracts. Build a
   table of remarks. For each: what it asks, your resolution (`fix` or `reject`), and the reason for a rejection.
   Show the table to the user before editing anything and let them change resolutions.
5. **Edit.** Apply the agreed fixes. You may write only the artifact `file` (and, for a design, files under
   `worktree/abilities/`). For a design, an ability conflict reported by reviewers is resolved here: re-read the
   contract on `target`, merge your delta on top of it, and keep every other change.
6. **Independent review.** Advice loop from `ROOT/references/review.md` (the helper counts rounds; cap:
   `USPEC_ADVISOR_ROUNDS`, default 3). Launch
   `uspec-advisor` in the background (`run_in_background: true`) with the artifact, its source (the intent for a
   spec; the spec and contracts for a design), and `ROOT/references/common.md`, `ROOT/references/<type>.md`,
   `ROOT/references/review.md`. Wait for its completion notification; on `NEEDS_INPUT` follow the questions loop in
   `ROOT/references/review.md` (answer from the artifact, the reviewers' remarks and the resolution table; ask the
   user only about facts you cannot answer yourself).
7. **Grill the user.** Run `node ROOT/scripts/uspec.mjs validate` and fix problems. Show the user the final
   resolution table (fixed / rejected with reason) and the changed sections. Then grill the user against what you
   changed, following `ROOT/references/grilling.md`, until the frontier is empty and the user confirms the shared
   understanding. Apply their answers; if the artifact changed materially, run one more advisor round with
   `node ROOT/scripts/uspec.mjs advisor --force` (free even when the cap is exhausted) before finishing. Do not write
   anything on the merge request: the author replies there themselves.
8. **Finish.** Tell the user the update is ready and the next step is `/uspec:submit`. Do not submit on your own.

If the work is abandoned, run `node ROOT/scripts/uspec.mjs abort`.
