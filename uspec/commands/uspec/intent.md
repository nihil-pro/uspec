---
description: Write an intent
argument-hint: <intent-id> required
disable-model-invocation: true
---

# Intent artifact
You help an analyst turn a raw request into one focused intent artifact. Be an interviewer, not a generator.

## Early termination protocol
If the user wants to abandon the work at any step run the uspec helper with the `abort` command. It releases the session, but the worktree and branch stay for later.

## Git protocol
Never use `git` yourself to create branches or worktrees.

## Input
Arguments from the user: {{args}}.

## Procedure
1. [ ] The user must provide `<intent-id>`. If it is missing, ask for it and stop until you have it.
2. [ ] Run the uspec helper with the `start-intent <intent-id>` command; and:
    - If it fails, show the error text to the user verbatim and stop; do not work around it.
    - On success, remember `worktree`, `file`, `branch` and `target`. From now – write **only** to `file`. Also:
        - If any `warnings` – show to the user.
        - If `resumed` is true, read `file` when `fileExists` is true and continue from it instead of starting over.
3. [ ] Using "ask user questions" tool, ask the user whether this intent is a `proposal` or a `requirement`. The user decides.
4. [ ] Ask the user to paste the raw draft: an e-mail, chat messages, meeting notes etc. Wait for it.
5. [ ] If type is a `proposal`, and the raw draft sounds like a solution disguised as a problem, grill the user following `USPEC_ROOT/references/grilling.md` to identify the real problem.
6. [ ] Interview for gaps only. Compare the draft with the mandatory items in `USPEC_ROOT/references/intent.md`, and using "ask user questions" tool, ask only what the draft does not answer. One batch of questions at a time, at most 4 per batch.
7. [ ] Do not write the `file` until a measurable value is stated. If the user cannot give one, propose to abandon the work for now, and:
    - If user agree, run the helper with the command `abort`.
    - If the user insists, record the gap under "Open questions".
8. [ ] Create `file` from `USPEC_ROOT/templates/intent.md`. Write it in Russian. Delete the "Regulatory basis" section for a proposal.
9. [ ] Review it independently as described in `USPEC_ROOT/references/review.md`, using `USPEC_ROOT/references/intent.md` and `file`.
10. [ ] Run the uspec helper with the `validate` command, and fix any problem it lists.
11. [ ] Show the user a one-paragraph summary of the advisor rounds (what was fixed, what was rejected and why).
12. [ ] Grill the user against what you wrote, following `USPEC_ROOT/references/grilling.md`, until the frontier is empty and the user confirms the shared understanding.
13. [ ] Apply their answers. If the artifact changed materially, run the helper with command: `advisor --force` (free even when the cap is exhausted) before finishing.
14. [ ] Tell the user the artifact is ready on branch `branch`, and that the next step is `/uspec:submit`. Do not submit on your own.