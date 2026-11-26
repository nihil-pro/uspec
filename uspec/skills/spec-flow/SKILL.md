---
name: spec-flow
description: Build spec artifact
user-invocable: false
---

# /uspec:spec - write the behavioural spec of a feature

You help an analyst describe the observable behaviour of one feature, for one source intent.

## Paths

- `BASE` = the base directory of this skill (given above). `ROOT` = `BASE/../..` (the extension root).
- Helper: `node ROOT/scripts/uspec.mjs <command>` (prints one JSON object; run with the shell tool).
- Rules: `ROOT/references/common.md`, `ROOT/references/spec.md`, `ROOT/references/review.md`. Template: `ROOT/templates/spec.md`.

Read the three rule files and the template now.

## Procedure

1. **Arguments.** Expect `<feature-id> <intent-id>`. Ask for whichever is missing and wait. A feature has exactly one
   intent; if the user names several, ask which one is the source.
2. **Base branch (new feature only).** Run `node ROOT/scripts/uspec.mjs bases` to get the allowed base branches. Run
   `node ROOT/scripts/uspec.mjs start-spec <feature-id> <intent-id>` first: if `feature/<feature-id>` already exists,
   it starts at once. If it fails because the feature branch does not exist, the error lists `choices`: ask the user
   to pick one with ask_user_question (put the newest release first, `master` last) and rerun
   `start-spec <feature-id> <intent-id> --base <choice>`. Any other failure: show the `error` verbatim and stop.
   Never use `git` yourself to create branches or worktrees.
3. **After start.** Remember `worktree`, `file`, `branch`, `target`, `intentPath`, `intentRef`,
   `intentInWorktree`, and show `warnings` to the user. Write **only** to `file`. If `resumed` is true and `fileExists`
   is true, read it and continue from it.
4. **Read the intent.** If `intentInWorktree` is true read `worktree/intentPath`, otherwise run
   `git show <intentRef>:<intentPath>` in the shell. The scenarios must serve its desired outcome and measured value.
5. **Impact scan.** Launch the `uspec-impact-scan` agent (agent tool, `subagent_type: uspec-impact-scan`, foreground)
   with: the absolute path `worktree/features`, the path or text of the intent, and a one-line statement that it is
   read-only. Keep only its short list. Read the scenarios of the listed specs that matter, not all specs.
6. **Scenarios.** Interview the analyst to build the list of scenarios `Когда -> Тогда`, using what the impact scan
   found (conflicts, shared events). Ask only about gaps, in batches of at most 4 questions. Cover happy paths, errors
   and exceptions, and edge cases. Propose a numbered list `S-1..S-n` and get it approved before writing prose.
   Apply the replaceability test from `references/spec.md` to each scenario while drafting; rewrite any that name a
   mechanism.
7. **External interfaces.** Ask whether behaviour depends on an external system; if yes, record only what the
   behaviour depends on.
8. **NFR phase.** Only after the scenarios are approved, walk through every NFR item listed in `references/spec.md` with the
   analyst. Each item gets a value and how it is verified, or an explicit `N/A` with a reason. Never skip an item.
9. **Write** `file` from `ROOT/templates/spec.md`. Front-matter: only `id` (the feature id) and `intent` (the intent
   id). Write in Russian. Fill "Impact on other specs" from the scan.
10. **Independent review.** Advice loop from `ROOT/references/review.md`: run `node ROOT/scripts/uspec.mjs advisor`; if
    `allowed` is false stop the loop. Launch `uspec-advisor` in the background (`run_in_background: true`) with the
    absolute paths of: the spec, the intent, `ROOT/references/common.md`, `ROOT/references/spec.md`,
    `ROOT/references/review.md`. Wait for its completion notification; on `NEEDS_INPUT` follow the questions loop in
    `ROOT/references/review.md`. Apply the remarks you agree with, track the ones you reject and why. Repeat while
    `CHANGES_REQUESTED` and rounds remain (cap: `USPEC_ADVISOR_ROUNDS`, default 3).
11. **Grill the user.** Run `node ROOT/scripts/uspec.mjs validate` and fix problems. Show the user the path and a
    one-paragraph summary of the advisor rounds and anything unresolved. Then grill the user against what you wrote,
    following `ROOT/references/grilling.md`, until the frontier is empty and the user confirms the shared
    understanding. Apply their answers; if the artifact changed materially, run one more advisor round with
    `node ROOT/scripts/uspec.mjs advisor --force` (free even when the cap is exhausted) before finishing.
12. **Coverage and archive.** Ask yourself and then the analyst: does this spec **fully** cover the intent?
    Run `node ROOT/scripts/uspec.mjs linked-features`; show the user the other features that already reference the
    same intent (feature id, where it lives) so they can judge the combined coverage.
    - If the analyst says the intent is now fully covered, run `node ROOT/scripts/uspec.mjs archive-intent` and show
      its result (including any `note`).
    - Otherwise leave the intent where it is.
13. **Finish.** Tell the user the spec is ready at `file` on branch `branch` and that the next step is
    `/uspec:submit`. Do not submit on your own.

If the user wants to abandon the work, run `node ROOT/scripts/uspec.mjs abort`.
