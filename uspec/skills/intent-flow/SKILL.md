---
name: intent-flow
description: Procedure behind /uspec:intent. Load it only when the /uspec:intent command tells you to.
user-invocable: false
---

# /uspec:intent - write a proposal or a requirement

You help an analyst turn a raw request into one focused intent artifact. Be an interviewer, not a generator.

## Paths

- `BASE` = the base directory of this skill (given above). `ROOT` = `BASE/../..` (the extension root).
- Helper: `node ROOT/scripts/uspec.mjs <command>`. It prints one JSON object. Run it with the shell tool.
- Rules: `ROOT/rules/common.md`, `ROOT/rules/intent.md`, `ROOT/rules/review.md`. Template: `ROOT/templates/intent.md`.

Read the three rule files and the template now.

## Procedure

1. **Arguments.** The user gave `<intent-id>`. If it is missing, ask for it and stop until you have it.
2. **Start.** Run `node ROOT/scripts/uspec.mjs start-intent <intent-id>` from the spec repository (your current
   directory). If it fails, show the `error` text to the user verbatim and stop; do not work around it. Never use
   `git` yourself to create branches or worktrees.
   On success remember `worktree`, `file`, `branch`, `target`, `language`, and `warnings` (show warnings to the user).
   From now on write **only** to `file` (an absolute path inside `worktree`). The write guard blocks everything else.
   If `resumed` is true, read `file` when `fileExists` is true and continue from it instead of starting over.
3. **Type.** Ask the user (ask_user_question) whether this intent is a `proposal` or a `requirement`. Its id prefix
   hints at the type (`P-` proposal, `R-` requirement) but the user decides.
4. **Draft first.** Ask the user to paste the raw draft: an e-mail, chat messages, meeting notes. Wait for it.
5. **Interview for gaps only.** Compare the draft with the mandatory items in `rules/intent.md`. Ask only what the
   draft does not answer, one batch of questions at a time (at most 4 per batch, use ask_user_question when the
   answers are choices). Mandatory facts: the problem and who is affected, the desired outcome, the **measurable
   value** (metric, baseline, target, when and how it is measured), what is out of scope; for a requirement also the
   regulator or document, the clause, the deadline.
   **Hard gate:** do not write the file until a measurable value is stated. If the user cannot give one, record the
   gap under "Open questions" only after telling the user that the intent will be rejected by `/uspec:advice`.
6. **Write.** Create `file` from `ROOT/templates/intent.md`. Front-matter: only `id`, `type`, `title`, `tldr`.
   Write it in the artifact language from `language`. Delete the "Regulatory basis" section for a proposal. Keep the
   intent free of implementation details; move any technical wish to "Open questions" or drop it.
7. **Independent review.** Run the advice loop described in `ROOT/rules/review.md`:
   - `node ROOT/scripts/uspec.mjs advisor` -> if `allowed` is false, stop the loop and go to step 8.
   - Launch the `uspec-advisor` agent (agent tool, `subagent_type: uspec-advisor`, foreground) with the absolute paths
     of: the artifact, `ROOT/rules/common.md`, `ROOT/rules/intent.md`, `ROOT/rules/review.md`. Nothing else.
   - Apply remarks you agree with; keep a list of any you reject and why. Repeat while the verdict is
     `CHANGES_REQUESTED` and rounds remain (cap 3).
8. **Human review.** Run `node ROOT/scripts/uspec.mjs validate`. Fix any problem it lists. Then show the user the
   artifact path and a short summary of the advisor rounds (what was fixed, what was rejected and why, anything still
   open). Ask the user for remarks. Apply them and repeat until the user has none.
9. **Finish.** Tell the user the artifact is ready at `file` on branch `branch`, and that the next step is
   `/uspec:submit`. Do not submit on your own.

If the user wants to abandon the work, run `node ROOT/scripts/uspec.mjs abort` (it only releases the session; the
worktree and branch stay for later).
