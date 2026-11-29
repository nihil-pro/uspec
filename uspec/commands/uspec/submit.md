---
description: Commit, push and print the link for creating the merge request
disable-model-invocation: true
---

## Git protocol
Never use `git` yourself to create branches or worktrees.

## Procedure
1. Run the uspec helper with the `status` command. If `active` is false, tell the user there is nothing to submit and stop. Otherwise:
    1. Compose a commit summary. Describe what changed: one line, imperative, at most 70 characters, in Russian. It must not contain any attribution line. The helper prefixes it as `<type>(<id>): `.
    2. Run the uspec helper with the `submit --message "<summary>"` command. Quote the argument for the shell safely. And:
        - On failure, show the `error` verbatim and stop. The user must fix the cause, or ask you to help.
        - On success report to the user, concisely:
            - the commit subject, the pushed `branch` and its `target`;
            - the merge request `link` (or the `linkNote` if there is none);
            - any `warnings`.
    3. End with this instruction, in Russian: End this session now, and start a fresh one for the next step to free the context. The worktree stays at `worktree` for `/uspec:update` later.