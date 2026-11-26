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
# local development
qwen extensions link /absolute/path/to/uspec

# from git
qwen extensions install <git-url>
```

Requires Node.js 20+ and git 2.5+ (worktrees). `gh` or `glab` are optional and only used by `/uspec:update`.
Run `qwen extensions link` in an interactive terminal: the extension has settings that are prompted at install time.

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
| `USPEC_ID_PATTERN_INTENT` | `^[PR]-\d+$` | regular expression for intent ids |
| `USPEC_ID_PATTERN_FEATURE` | `^F-\d+$` | regular expression for feature ids |
| `USPEC_PR_LINK_TEMPLATE` | empty | placeholders `{web_url} {host} {path} {source} {target}`; empty = detect GitHub/GitLab |
| `USPEC_COMMENTS_SOURCE` | `auto` | `auto`, `gh`, `glab` or `mcp:<server>` |
| `USPEC_ADVISOR_ROUNDS` | `3` | cap of automatic advisor rounds per artifact; the post-grilling verification round (`advisor --force`) is free and runs even when the cap is exhausted |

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

## The `qwen-uspec` alias

On the first session after install, a `SessionStart` hook adds a marked block to your shell's rc file
(`~/.zshrc` for zsh, `~/.bashrc` for bash, detected from `$SHELL`) defining the `qwen-uspec` alias. Later sessions
verify the block and update it in place; your other rc content is never touched. Run `source ~/.zshrc` (or open a
new terminal) once after it appears.

The arguments behind the alias are a placeholder: edit `QWEN_ARGS` (and `QWEN_ENV`) in `scripts/install-alias.mjs`
and the next session updates the alias. Verified flags: `--append-system-prompt <text>` / `--system-prompt <text>`
(string, not a file), `--exclude-tools <name>...`, `--disable-mcp-server <name>...`, `-e uspec` (load only uspec).
Skills have no CLI flag: set `QWEN_CODE_SYSTEM_SETTINGS_PATH` in `QWEN_ENV` to a settings file with
`skills.disabled`. Do not use `--safe-mode`: it disables hooks and extensions too, i.e. uspec itself.

## Development

```bash
npm test      # node:test, no dependencies, no build step
```

```text
qwen-extension.json   manifest (settings + hooks)
commands/uspec/*.md   thin human-only commands, each loads a hidden skill
skills/*-flow/        the procedures (hidden, user-invocable: false)
agents/               uspec-advisor, uspec-impact-scan (read-only tools)
references/ templates/     rules per artifact type and templates, kept apart from the commands
scripts/              uspec.mjs helper, guard.mjs hook, lib/
test/                 unit tests and end-to-end tests on throwaway git repositories
```

The rule and template files are the portable part: another host can reuse them with its own thin command wrappers.

## Limits

- The helper needs a regular clone (`.git` directory); repositories where `.git` is a file (submodules, nested
  worktrees as the main checkout) are rejected with a clear message.
- Branch creation dates for the base-branch choices come from the tip commit date.
- The guard cannot see writes done through shell commands; the skills instruct the agent not to do that.
- Qwen Code extension skills are registered as `uspec:<name>`; the commands load them by that name.
