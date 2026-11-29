---
description: Write the technical design of a feature
argument-hint: <feature-id> required
disable-model-invocation: true
---
---

# Design artifact
You help the user to design, how an approved spec will be implemented. Be an interviewer, not a generator.

## Early termination protocol
If the user wants to abandon the work at any step run the helper with the command `abort`. It releases the session, but the worktree and branch stay for later.

## Git protocol
Never use `git` yourself to create branches or worktrees.

## Input
Arguments from the user: {{args}}.

## Procedure
1. [ ] The user must provide `<feature-id>`. If it is missing, ask for it and stop until you have it.
2. [ ] Run uspec helper with command `start-design <feature-id>`. And:
    - If it fails, show the error text to the user verbatim and stop; do not work around it.
    - On success, remember `worktree`, `file`, `branch`, `target`, `specFile` and `abilities`. You may write only `file` and files under `worktree/abilities/`. Also:
        - If any `warnings` – show to the user.
        - If `resumed` is true and `fileExists` is true, read `file` and continue.
3. [ ] Read the spec** at `specFile`. Its scenarios `#{N}` and NFR rows are the requirements of this design.
4. [ ] Collect the core domain terms.
5. [ ] Launch the `a` agent in background mode, to explore these terms under the `worktree/features/` for any feature that this design could potentially affect.
6. [ ] Launch the `b` agent in background mode, to explore these terms under the `worktree/abilities/` for any ability that the spec/design could depend on, or affect, or can rely on.
7. [ ] Wait for completion notification of both `a` and `b` agents.
8. [ ] Using ask user questions tool, ask the user only what the spec and similar existed designs do not answer (constraints of the target architecture, preferred technologies, existing components to reuse, deployment limits etc.). Batches of at most 3 questions. Propose an approach, show the alternatives you rejected, and get the human's agreement before drafting.
9. [ ] Show the human the list of existing abilities under the `worktree/abilities/` and ask, for every new or changed interface, which ability it belongs to or whether to create a new one. Do not decide placement alone.
10. [ ] Run uspec helper with command `overlaps <contract path>...` with the contract paths you intend to touch. If `overlaps` is non-empty for a branch, warn the human with the branch name and the files and let them decide how to proceed. Conflicts are resolved later with `/uspec:update`.
11. [ ] Write or modify contracts as a delta derived from the design, under `worktree/abilities/<ability>/<contract>.<ext>`, in a machine-readable format – `yaml`, `json`, `proto` (OpenAPI, AsyncAPI, Protobuf). And:
    - Never touch a contract that is not part of this design.
    - After write, try to validate with an installed validator (`spectral`, `buf`, etc.). If none is installed, say plainly that the contract was not validated.
12. [ ] Create `file` from `USPEC_ROOT/templates/design.md`. Write it in Russian. Include the scenario coverage table: every `#{N}` and NFR row must map to something.
13. [ ] Review it independently as described in `USPEC_ROOT/references/review.md`, using `USPEC_ROOT/references/design.md` and `file`.
14. [ ] Run uspec helper with command `validate`, and fix any problem it lists.
15. [ ] Show the user a one-paragraph summary of the advisor rounds (what was fixed, what was rejected and why).
16. [ ] Grill the user against what you wrote, following `USPEC_ROOT/references/grilling.md`, until the frontier is empty and the user confirms the shared understanding.
17. [ ] Apply their answers. If the artifact changed materially, run the helper with command: `advisor --force` (free even when the cap is exhausted) before finishing.
18. [ ] Tell the user the artifact is ready on branch `branch`, and that the next step is `/uspec:submit`. Do not submit on your own.