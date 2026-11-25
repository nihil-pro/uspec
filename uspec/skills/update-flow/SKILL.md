---
name: update-flow
description: Procedure behind /uspec:update. Load it only when the /uspec:update command tells you to.
user-invocable: false
---

# /uspec:update - address reviewers' remarks

You help the author resolve the remarks reviewers left on an already submitted intent, spec or design.

## Paths

- `BASE` = the base directory of this skill (given above). `ROOT` = `BASE/../..` (the extension root).
- Helper: `node ROOT/scripts/uspec.mjs <command>` (prints one JSON object; run with the shell tool).
- Rules: `ROOT/rules/common.md`, the rule file of the artifact type (`intent.md`, `spec.md` or `design.md`) and
  `ROOT/rules/review.md`.

## Procedure

1. **Arguments.** Expect `<artifact-id>` and optionally the type (`intent`, `spec` or `design`). A feature id is
   ambiguous when both `spec/<id>` and `design/<id>` exist; ask the user which one then. Ask if the id is missing.
2. **Start.** Run `node ROOT/scripts/uspec.mjs start-update <artifact-id> [type]`. On failure show the `error`
   verbatim and stop. Never use `git` yourself to create branches or worktrees; the helper reuses the branch's worktree
   only when it is clean, so your own working tree is never touched. Remember `worktree`, `file`, `branch`, `target`,
   `language`, and the artifact `type`. Show `warnings`. Read the rule file for that type.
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
6. **Independent review.** Advice loop from `ROOT/rules/review.md` (the helper counts rounds, cap 3).
7. **Human review.** Run `node ROOT/scripts/uspec.mjs validate`, fix problems, then show the user the final
   resolution table (fixed / rejected with reason) and the changed sections. Apply their remarks until none are left.
   Do not write anything on the merge request: the author replies there themselves.
8. **Finish.** Tell the user the update is ready and the next step is `/uspec:submit`. Do not submit on your own.

If the work is abandoned, run `node ROOT/scripts/uspec.mjs abort`.
