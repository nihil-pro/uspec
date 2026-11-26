---
name: design-flow
description: Build design artifact
user-invocable: false
---

You help the user to design how an approved spec will be implemented, write the `design.md` artifact, and update ability contracts.

## Paths
- `BASE` = the base directory of this skill. `ROOT` = `BASE/../..` (the extension root).
- Helper: `node ROOT/scripts/uspec.mjs <command>` (prints one JSON object; run with the shell tool).
- Rules: `ROOT/references/design.md`, `ROOT/references/review.md`. Template: `ROOT/templates/design.md`.

Read the three rule files and the template now.

## Procedure

1. **Arguments.** 
    Expect required `<feature-id>`. Ask for it if missing and wait.
2. **Start.** Run `node ROOT/scripts/uspec.mjs start-design <feature-id>`. On failure show the `error` verbatim and
   stop (for example, the spec has not been merged into the feature branch). Never use `git` yourself to create
   branches or worktrees.
3. **After start.** Remember `worktree`, `file`, `branch`, `target`, `specFile`, `abilities` (existing
   ability directories) and show `warnings`. You may write only `file` and files under `worktree/abilities/`.
   If `resumed` is true and `fileExists` is true, read `file` and continue.
4. **Read the spec** at `specFile`. List its scenarios `S-n` and NFR rows; they are the requirements of this design.
5. **Existing interfaces.** Read the contracts in `worktree/abilities/` that the spec could depend on or affect (use
   glob/grep by the domain terms; do not read everything). Note which ones this design will rely on or change.
6. **Interview.** Ask only what the spec and the code you can read do not answer: constraints of the target
   architecture, preferred technologies, existing components to reuse, deployment limits. Batches of at most 4
   questions. Propose an approach, show the alternatives you rejected, and get the human's agreement before drafting.
7. **Ability placement.** Show the human the list of existing ability directories (`abilities`) and ask, for every new
   or changed interface, which ability it belongs to or whether to create a new one. Do not decide placement alone.
8. **Overlap check.** Before writing contracts, run `node ROOT/scripts/uspec.mjs overlaps <contract path>...` with the
   contract paths you intend to touch. If `overlaps` is non-empty for a branch, warn the human with the branch name and
   the files and let them decide how to proceed. Conflicts are resolved later with `/uspec:update`.
9. **Contracts.** Write or modify contracts as a delta derived from the spec and the design, under
   `worktree/abilities/<ability>/<contract>.<ext>`, in a machine-readable format (OpenAPI, AsyncAPI, Protobuf). Never
   touch a contract that is not part of this design. Validate with an installed validator (`spectral lint <file>` for
   OpenAPI/AsyncAPI, `buf lint` for Protobuf; check with `command -v`). If none is installed, say plainly that the
   contract was not validated.
10. **Write** `file` from `ROOT/templates/design.md`. Front-matter: only `id` (feature id) and `abilities` (every
    created or changed contract path relative to the repository root, `abilities: []` when none). Include the scenario
    coverage table: every `S-n` and NFR row must map to something, and nothing may be built that no scenario needs.
    Write in Russian.
11. **Independent review.** Advice loop from `ROOT/references/review.md`: `node ROOT/scripts/uspec.mjs advisor`; stop when
    `allowed` is false. Launch `uspec-advisor` in the background (`run_in_background: true`) with the absolute paths
    of: the design, the spec, every contract file listed in the front-matter, `ROOT/references/common.md`,
    `ROOT/references/design.md`, `ROOT/references/review.md`. Wait for its completion notification; on `NEEDS_INPUT`
    follow the questions loop in `ROOT/references/review.md`. Apply remarks you agree with, track rejected ones.
    Cap: `USPEC_ADVISOR_ROUNDS`, default 3.
12. **Grill the user.** Run `node ROOT/scripts/uspec.mjs validate` and fix problems (it checks that the front-matter
    `abilities` matches the contract files really changed). Show the human the path and a one-paragraph advisor
    summary. Then grill the human against what you wrote, following `ROOT/references/grilling.md`, until the
    frontier is empty and the human confirms the shared understanding. Apply their answers; if the artifact changed
    materially, run one more advisor round with `node ROOT/scripts/uspec.mjs advisor --force` (free even when the
    cap is exhausted) before finishing.
13. **Finish.** Tell the human the design is ready at `file` on branch `branch` and that the next step is
    `/uspec:submit`. Do not submit on your own.

If the work is abandoned, run `node ROOT/scripts/uspec.mjs abort`.
