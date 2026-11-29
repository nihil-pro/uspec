---
description: Write the spec of a feature for an approved intent
argument-hint: <feature-id> <intent-id> required
disable-model-invocation: true
---

# Specification artifact
You help an analyst to design the behavioural spec and NFR of a feature, for one source intent.

## Early termination protocol
If the user wants to abandon the work at any step run the helper with the command `abort`. It releases the session, but the worktree and branch stay for later.

## Git protocol
Never use `git` yourself to create branches or worktrees.

## Input
Arguments from the user: {{args}}.

## Procedure
1. [ ] Expect `<feature-id>` and `<intent-id>`. Ask for whichever is missing and wait until you have it. A feature has exactly one intent; if several named, ask which one is the source.
2. [ ] Run uspec helper with command `start-spec <feature-id> <intent-id>`, and:
    - If it fails because the feature branch does not exist, the error lists `choices`. Using ask user questions tool – ask the user to pick one (put the newest release first, `master` last), then rerun helper with command `start-spec <feature-id> <intent-id> --base <choice>`.
    - On any other failures – show the `error` verbatim and stop.
    - On success, remember `worktree`, `file`, `branch`, `target`, `intentPath`, `intentRef` and `intentInWorktree`. From now – write **only** to `file`. Also:
        - If any `warnings` – show to the user.
        - If `resumed` is true and `fileExists` is true, read `file` and continue.
3. [ ] If `intentInWorktree` is true read `worktree/intentPath`, otherwise run `git show <intentRef>:<intentPath>` in the shell. The scenarios must serve its desired outcome and measured value.
4. [ ] Launch the `uspec-impact-scan` agent in foreground mode, with the absolute path to the `worktree/features` and the path or text of the intent. Keep only its short list. Read the scenarios of the listed specs that matter, not all specs.
5. [ ] Ask the user whether behaviour depends on an external system; if yes, record only what the behaviour depends on.
6. [ ] Write the `file` from `USPEC_ROOT/templates/spec.md`, in Russian:
    - Use everything you've collected for this step, including the impact scan for conflicts, shared events etc.;
    - Using ask user questions tool, ask the user only about gaps, in batches of at most 4 questions;
    - Cover happy paths, edge cases, errors and exceptions;
    - Propose a numbered list of scenarios `#1..#n` and get it approved;
7. [ ] After the scenarios are approved, walk through every NFR item listed in `USPEC_ROOT/references/spec.md` with the analyst. Each item gets a value and how it is verified, or an explicit `N/A` with a reason. Never skip an item. Suggest new ones if it's reasonable
8. [ ] Review it independently as described in `USPEC_ROOT/references/review.md`, using `USPEC_ROOT/references/spec.md` and `file`.
9. [ ] Run uspec helper with command `validate`, and fix any problem it lists.
10. [ ] Show the user a one-paragraph summary of the advisor rounds (what was fixed, what was rejected and why).
11. [ ] Grill the user against what you wrote, following `USPEC_ROOT/references/grilling.md`, until the frontier is empty and the user confirms the shared understanding.
12. [ ] Apply their answers. If the artifact changed materially, run the helper with command: `advisor --force` (free even when the cap is exhausted) before finishing.
13. [ ] Run uspec helper with the `linked-features` command, then:
    1. [ ] Ask yourself: does this spec **fully** cover the intent?
    2. [ ] Show the user the other features returned by the command (they reference the same intent), and your judgement, so they can judge the combined coverage.
    3. [ ] Ask the user: does this spec **fully** cover the intent?
14. [ ] If the analyst says the intent is now fully covered, run uspec helper with the `archive-intent` command, and show its result (including any `note`). Otherwise, leave the intent where it is.
15. [ ] Tell the user the artifact is ready on branch `branch`, and that the next step is `/uspec:submit`. Do not submit on your own.