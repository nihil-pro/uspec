# uspec
A [Qwen Code](https://github.com/QwenLM/qwen-code) extension for spec-driven development. Each part of a specification
is written by the team member who owns its consequences, stays small enough to review properly, and is verified by an
independent read-only reviewer before a human sees it.

| Artifact | Written by | Answers | Lives in |
| --- | --- | --- | --- |
| Intent (proposal or requirement) | analyst | what and why, how the value is measured | `intents/<id>.md`, `intents/archive/` |
| Spec | analyst | what observable behaviour the system must have (scenarios + NFR) | `features/<id>/spec.md` |
| Design | architect / tech lead / developer | how it is achieved technically | `features/<id>/design.md` |
| Ability | produced by `/uspec:design` | machine-readable program interfaces (OpenAPI, AsyncAPI, Protobuf) | `abilities/<ability>/<contract>.<ext>` |

Implementation (step 4 of the process) is deliberately out of scope: developers use their own tooling.

## Install

```bash
git clone <repo-url> uspec
cd uspec
node install.mjs        # or: npm run setup
```

The installer (macOS / Linux / Windows, Node.js 20+, no dependencies):
1. runs `qwen extensions install <this directory>` — interactive, answer the consent and settings prompts;
2. creates the `qwen-uspec` alias.

Requires the `qwen` CLI on PATH and git 2.5+ (worktrees). `gh` or `glab` are optional, only used by `/uspec:update`.
For live development use `qwen extensions link <path>` instead; an installed copy only re-syncs on a version bump
(`qwen extensions update uspec`).

## Commands

| Command | Purpose |
| --- | --- |
| `/uspec:intent <intent-id>` | Interview the analyst and write a proposal or requirement. Asks for the type. |
| `/uspec:spec <feature-id> <intent-id>` | Scenarios (`Когда -> Тогда`) then the NFR phase. Creates `feature/<id>` if missing. |
| `/uspec:design <feature-id>` | Technical design, plus delta updates of `abilities/` contracts. |
| `/uspec:update <artifact-id> [spec\|design\|intent]` | Read reviewers' remarks and fix the artifact. |
| `/uspec:submit` | Validate, commit, push, print the merge request link and the reviewer roles to add. |

The independent review (`uspec-advisor`) is an automatic step inside every authoring command, not a user command.

All commands are human-only (`disable-model-invocation`): the model never starts them on its own.

## Flow

```text
/uspec:intent P-101  -> review -> /uspec:submit -> MR into master
/uspec:spec F-101 P-101 (pick base branch) -> review -> /uspec:submit -> MR into feature/F-101
/uspec:design F-101  -> review -> /uspec:submit -> MR into feature/F-101
review remarks -> /uspec:update <id> -> /uspec:submit
```

Inside each authoring command: interview -> draft -> up to `USPEC_ADVISOR_ROUNDS` (default 3) automatic rounds of the `uspec-advisor` agent (it grills
the author with frontier questions) -> the author grills the user against the written artifact until everything is
covered and confirmed -> `/uspec:submit`. After `/uspec:submit`, end the session and start a fresh one for the next step.

The advisor runs in the background and may return questions (`NEEDS_INPUT`) instead of a verdict. The author answers
them via `send_message` continuation (the advisor keeps its context); the user is asked only when the author cannot
answer a question itself. The exchange is not fully hidden - tool calls and completion notifications appear in the
transcript - but the advisor's reasoning stays in its own transcript (`/tasks`).

## Branches

| Branch | From | Merged into |
| --- | --- | --- |
| `intent/<id>` | `master` | `master` |
| `feature/<id>` | a base you pick: 2 newest `release/*` + `dev`/`develop`/`development` + `master`, or 3 newest `release/*` + `master` when there is no dev branch | `release/<version>` (by the release manager, manually) |
| `spec/<id>` | `feature/<id>` | `feature/<id>` |
| `design/<id>` | `feature/<id>` | `feature/<id>` |

Every artifact gets its **own git worktree** at `<repo>/.qwen/worktrees/<branch-slug>`. Your own checkout is never
switched, stashed or modified, and several artifacts can be worked on in parallel in separate sessions. An existing
worktree is reused only when it is clean; a dirty one is a hard stop.

Preconditions are hard stops without override: `/uspec:spec` needs the intent merged on `master` (active or archived),
`/uspec:design` needs the spec merged into `feature/<id>`, `/uspec:update` needs the artifact branch.

## Rules the extension enforces

- **Replaceability test.** If a technical solution cannot be swapped for another mechanism without editing the spec,
  the spec is wrong. The spec author and the advisor check every scenario and NFR against it.
- **Measurable value is a gate** for an intent: the file is not written without metric, baseline, target and date.
- **Write guard.** A `PreToolUse` hook restricts `write_file`, `edit` and `notebook_edit` to the active command's files
  (intent: its own file; spec: its own file; design: its own file and `abilities/**`). It allows everything when no uspec
  command is active and blocks all writes when `.uspec/state.json` is malformed. Shell commands are not restricted.
- **Submit scope.** `/uspec:submit` refuses to commit files outside the active command's scope, and refuses a design
  whose front-matter `abilities` does not match the contracts really changed.
- **No attribution lines** in commit messages. Commit subject: `<type>(<id>): <summary>`.

## Language

Fixed, not configurable: the agent always talks to the user in Russian, and artifacts and commit summaries are
written in Russian. The extension's own instructions (commands, skills, references) stay in English.

## Settings

All optional. Set at install/link time, or later with `qwen extensions settings set uspec <name>`.

| Setting (env var) | Default | Meaning |
| --- | --- | --- |
| `USPEC_ID_PATTERN_INTENT` | `^[A-Z]+-\d+$` | regular expression for intent ids (e.g. `ABC-123`) |
| `USPEC_ID_PATTERN_FEATURE` | `^[A-Z]+-\d+$` | regular expression for feature ids (e.g. `ABC-123`) |
| `USPEC_PR_LINK_TEMPLATE` | empty | placeholders `{web_url} {host} {path} {source} {target}`; empty = detect GitHub/GitLab |
| `USPEC_COMMENTS_SOURCE` | `auto` | `auto`, `gh`, `glab` or `mcp:<server>` |
| `USPEC_ADVISOR_ROUNDS` | `3` | cap of automatic advisor rounds per artifact, minimum 2; the post-grilling verification round (`advisor --force`) is free and runs even when the cap is exhausted |

Since both patterns share the same default, `/uspec:update` infers the artifact type from existing branches, not from the id.

The helper also reads these from `~/.qwen/.env`, `<repo>/.qwen/.env`, `<repo>/.env` and the process environment.
Ids are always restricted to letters, digits, `.`, `_`, `-` (they become branch names and paths), whatever pattern you set.

## Review comments (`/uspec:update`)

Depending on the remote, the helper uses `gh` (GitHub, GraphQL review threads) or `glab` (GitLab discussions) to read
open threads of the merge request for the branch. With `mcp:<server>` the agent uses that MCP server's tools. If the
tool is missing, unauthenticated or no merge request exists, you are asked to paste the remarks. The extension never
replies on the merge request.

## Repository state

| Path | Purpose |
| --- | --- |
| `<worktree>/.uspec/state.json` | the active command (type, ids, branch, base, target, advisor round) |
| `<repo>/.uspec/sessions/<session>.json` | binds a Qwen session to its worktree so the guard knows the scope |

Both are git-ignored through `.git/info/exclude`, so no tracked file is touched. `uspec abort` (run by the agent when
you abandon the work) releases the session and keeps the branch and worktree.

## Path resolution

A `SessionStart` hook announces `USPEC_ROOT` (the absolute extension root) and `USPEC_HELPER` (the exact helper
command) into the session context; the commands use those values verbatim. If they are absent, the fallback is
`qwen extensions list` → the `Path:` line of uspec. No path is ever guessed or reconstructed.

Note: `qwen extensions install` from a local path creates a **copy**; after editing the source, bump `version` and
run `qwen extensions update uspec` (or use `qwen extensions link` for live edits).

## MCP server

`mcp-server.mjs` is a stdio MCP server (no dependencies, no build step) registered in `qwen-extension.json` as the
`uspec` server. Its tools mirror the CLI helper one-for-one (`start-intent`, `start-spec`, `start-design`,
`start-update`, `bases`, `status`, `validate`, `advisor`, `overlaps`, `linked-features`, `archive-intent`, `comments`,
`submit`, `abort`) and return the same JSON. The client launches it with the workspace as cwd, so the commands work
even when the shell tool is prohibited from executing scripts outside the workspace.

## The `qwen-uspec` alias

Created by `install.mjs` as a marked block (`# >>> uspec qwen-uspec alias >>>`), added once and updated in place on
re-install; your other rc/profile content is never touched.

- **macOS / Linux**: an alias in `~/.zshrc` or `~/.bashrc` (detected from `$SHELL`):
  `QWEN_CODE_SYSTEM_SETTINGS_PATH=<repo>/qwen-uspec-settings.json qwen --system-prompt "$(cat <repo>/prompt.md)"`.
- **Windows**: a `qwen-uspec` function in both PowerShell profiles (Windows PowerShell 5.1 and PowerShell 7) that
  sets the same env var and passes `Get-Content -Raw prompt.md` to `--system-prompt`.

The prompt file is read **at every invocation**, so editing `prompt.md` takes effect immediately. Put tool/MCP/skill
restrictions into `qwen-uspec-settings.json` (it is applied through `QWEN_CODE_SYSTEM_SETTINGS_PATH`; there is no
`--config` CLI flag). Do not use `--safe-mode`: it disables hooks and extensions too, i.e. uspec itself.
If you move or re-clone the repository, run `node install.mjs` again — the alias embeds absolute paths.

## Development

```bash
npm test      # node:test, no dependencies, no build step
```

```text
qwen-extension.json   manifest (settings + hooks)
commands/uspec/*.md   human-only commands with the full procedure inline
agents/               uspec-advisor, uspec-impact-scan (read-only tools)
references/ templates/     rules per artifact type and templates, kept apart from the commands
scripts/              uspec.mjs helper, guard.mjs + session-start.mjs + install-alias.mjs hooks, lib/
test/                 unit tests and end-to-end tests on throwaway git repositories
```

The rule and template files are the portable part: another host can reuse them with its own thin command wrappers.

## Limits

- The helper needs a regular clone (`.git` directory); repositories where `.git` is a file (submodules, nested
  worktrees as the main checkout) are rejected with a clear message.
- Branch creation dates for the base-branch choices come from the tip commit date.
- The guard cannot see writes done through shell commands; the skills instruct the agent not to do that.
- Qwen Code extension skills are registered as `uspec:<name>`; the commands load them by that name.
