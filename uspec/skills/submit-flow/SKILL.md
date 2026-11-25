---
name: submit-flow
description: Procedure behind /uspec:submit. Load it only when the /uspec:submit command tells you to.
user-invocable: false
---

# /uspec:submit - commit, push, print the merge request link

## Paths

- `BASE` = the base directory of this skill (given above). `ROOT` = `BASE/../..` (the extension root).
- Helper: `node ROOT/scripts/uspec.mjs <command>`.

## Procedure

1. Run `node ROOT/scripts/uspec.mjs status`. If `active` is false, tell the user there is nothing to submit and stop.
2. Compose a commit summary: one line, imperative, at most 70 characters, in the artifact language, describing what
   changed (for example "add scenarios and NFR"). It must not contain any attribution line. The helper prefixes it as
   `<type>(<id>): `.
3. Run `node ROOT/scripts/uspec.mjs submit --message "<summary>"`. Quote the argument for the shell safely.
   - On failure, show the `error` verbatim (including the listed problems or stray files) and stop. Do not retry with
     other git commands; the user must fix the cause.
4. On success report to the user, concisely:
   - the commit subject, the pushed `branch` and its `target`;
   - the merge request `link` (or the `linkNote` if there is none);
   - the reviewer roles to add (`reviewerRoles`);
   - any `warnings`.
5. End with this instruction, in the user's language: end this session now and start a fresh one for the next step to
   free the context. The worktree stays at `worktree` for `/uspec:update` later.
