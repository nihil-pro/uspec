# Rules common to every uspec artifact

## Principle

Every artifact is written by the role that owns the consequences of its decisions, and each artifact stays small and
focused. One artifact answers one question; never mix the questions of the neighbouring artifacts.

| Artifact | Answers | Must not contain |
| --- | --- | --- |
| Intent (proposal or requirement) | What do we want and why, and how is the value measured? | Implementation details, technology choices, program interfaces |
| Spec | What observable behaviour must the system have? | The mechanism that produces the behaviour |
| Design | How is that behaviour achieved technically? | New observable behaviour not present in the spec |
| Ability | Which program interfaces exist (machine-readable contracts) | Prose, markdown |

## Authors and responsibility

- The system works per spec but a scenario is missing: the analyst is responsible.
- The implementation does not satisfy the spec: the architect or tech lead is responsible.
- Everything works and the value is not achieved: the hypothesis was wrong.

## Style

- Short, concrete sentences. One fact per bullet. No marketing language, no filler.
- Every statement must be verifiable by a reviewer; remove statements that cannot be checked.
- Do not invent facts. When something is unknown, put it into "Open questions" instead of guessing.
- Write the artifact in the configured artifact language. Keep ids, front-matter keys and code identifiers unchanged.
