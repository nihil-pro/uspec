---
name: advice-flow
description: Procedure behind /uspec:advice. Load it only when the /uspec:advice command tells you to.
user-invocable: false
---

# /uspec:advice - independent review of the current artifact

## Paths

- `BASE` = the base directory of this skill (given above). `ROOT` = `BASE/../..` (the extension root).
- Helper: `node ROOT/scripts/uspec.mjs <command>`.

## Procedure

1. Run `node ROOT/scripts/uspec.mjs status`. If `active` is false, tell the user to start `/uspec:intent`,
   `/uspec:spec`, `/uspec:design` or `/uspec:update` first, and stop.
2. Take `state.artifact.type`, `state.artifact.id`, `state.artifact.intentId`, `worktree`. The artifact file is
   `intents/<id>.md`, `features/<id>/spec.md` or `features/<id>/design.md` inside `worktree`.
3. Run `node ROOT/scripts/uspec.mjs advisor`. If `allowed` is false, tell the user the cap of automatic rounds was
   reached and offer `node ROOT/scripts/uspec.mjs advisor --reset` only if they ask for more; stop otherwise.
4. Launch the `uspec-advisor` agent (agent tool, `subagent_type: uspec-advisor`, foreground) with absolute paths of the
   artifact, the source artifact (the intent for a spec: `worktree/intents/<intentId>.md`, or the file under
   `intents/archive/`, or fetch it with `git show` into a temp file if it is not in the worktree; the spec for a
   design), the contracts listed in a design's front-matter `abilities`, and the rule files `ROOT/rules/common.md`,
   `ROOT/rules/<type>.md`, `ROOT/rules/review.md`. Give it nothing else.
5. Show the user the numbered remarks as returned. Do not edit the artifact yourself in this command; the user decides
   what to apply (they can ask you to). State the round number out of the cap.
