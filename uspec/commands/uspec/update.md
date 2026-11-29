---
description: Address reviewers' remarks on an intent, spec or design
argument-hint: <artifact-id> required
disable-model-invocation: true
---

# Update artifact after review
You help the author resolve the remarks reviewers left on an already submitted artifact.

## Early termination protocol
If the user wants to abandon the work at any step run the helper with the command `abort`. It releases the session, but the worktree and branch stay for later.

## Git protocol
Never use `git` yourself to create branches or worktrees.

## Input
Arguments from the user: {{args}}.

## Procedure
1. [ ] Expect `<artifact-id>` and type: `intent`, `spec` or `design`. Ask for whichever is missing and wait until you have it.
2. [ ] Run the uspec helper with the `start-update <artifact-id> [type]` command, and:
    - On failure show the `error` verbatim and stop.
    - On success, remember `worktree`, `file`, `branch`, `target`, and the artifact `type`. From now – write **only** to `file`. Also:
        - If any `warnings` – show to the user.
        - Read the `USPEC_ROOT/references/<artifact-type>.md`
3. [ ] Run the uspec helper with the `comments` command, and if it responds with:
    - `items`: these are the open review threads and comments of the merge request;
    - `fallback: "paste"` and a `reason`: tell the user why, and ask them to paste the reviewers' remarks.
    - `fallback: "mcp"`: use the tools of the MCP server named in `server` to read the open review threads of the merge request for `branch`; if that fails, ask the user to paste them.
4. [ ] Read the artifact at `file`, and:
    - for a spec: its intent;
    - for a design: its spec and contracts;
5. [ ] Build a table of remarks. For each: what it asks, your resolution: `fix` or `reject`, and the reason for a rejection.
6. [ ] Show the table to the user before editing anything, and let them change resolutions.
7. [ ] Apply the agreed fixes. You may write only the artifact `file`, and, for a design, files under `worktree/abilities/`. For a design, an ability conflict reported by reviewers is resolved here: re-read the contract on `target`, merge your delta on top of it, and keep every other change.
8. [ ] Review it independently as described in `USPEC_ROOT/references/review.md`, using `USPEC_ROOT/references/<artifact-type>.md` and `file`.
9. [ ] Run uspec helper with command `validate`, and fix any problem it lists.
10. [ ] Show the user a one-paragraph summary of the advisor rounds (what was fixed, what was rejected and why).
11. [ ] Grill the user against what you wrote, following `USPEC_ROOT/references/grilling.md`, until the frontier is empty and the user confirms the shared understanding.
12. [ ] Apply their answers. If the artifact changed materially, run the helper with command: `advisor --force` (free even when the cap is exhausted) before finishing.
13. If the `type` is spec, run uspec helper with the `linked-features` command, then:
    1. [ ] Ask yourself: does this spec **fully** cover the intent?
    2. [ ] Show the user the other features returned by the command (they reference the same intent), and your judgement, so they can judge the combined coverage.
    3. [ ] Ask the user: does this spec **fully** cover the intent?
    4. [ ] If the analyst says the intent is now fully covered, run uspec helper with the `archive-intent` command, and show its result (including any `note`). Otherwise, leave the intent where it is.
14. [ ] Tell the user the artifact is ready on branch `branch`, and that the next step is `/uspec:submit`. Do not submit on your own.