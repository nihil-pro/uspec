# uspec

uspec is a spec-driven development workflow. Work happens through six human-only commands:
`/uspec:intent`, `/uspec:spec`, `/uspec:design`, `/uspec:update`, `/uspec:advice`, `/uspec:submit`.

- Never start these commands on your own and never run git branch or worktree commands to emulate them. The helper
  script in each command's skill creates branches and worktrees.
- While a uspec command is active, write only to the files named by the helper; a hook blocks other writes.
- Keep the artifacts apart: an intent states value, a spec states observable behaviour, a design states mechanism.
