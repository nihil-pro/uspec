# Design rules

A design describes how the system provides the behaviour required by the spec, at the level of technology and code.
It adds no new observable behaviour: everything it builds must trace back to a spec scenario or NFR.

## Content

- Approach, and the alternatives that were considered and rejected, with the reason.
- Components that are created or modified.
- Interaction schemes and protocols between components (mermaid sequence or component diagrams).
- Format and composition of transferred and stored data.
- Error codes that represent the exceptions provided by the spec; each code references its scenario (`S-n`).
- Infrastructure components and the amount of resources needed.
- Ability changes: which contracts under `abilities/` are created or modified.
- A coverage table: every scenario `S-n` and every NFR row -> where it is handled.

## Abilities

Designing a solution creates program interfaces. When they are scattered over designs they start duplicating or
conflicting with each other, so interfaces live in `abilities/<ability>/<contract>.<ext>` as machine-readable contracts:

- synchronous API: OpenAPI (`.yaml`/`.json`) or Protobuf (`.proto`);
- asynchronous API: AsyncAPI (`.yaml`/`.json`);
- any other format only if it supports programmatic validation. Never markdown.

Rules:

1. Show the human the existing ability directories and ask where each new or changed interface belongs (or whether to
   create a new ability). Do not decide placement alone.
2. Write contracts as a delta derived from the spec and the design: change only what this design requires. Never touch
   a contract that is not listed in the design front-matter `abilities`.
3. List every created or changed contract path in the front-matter `abilities` (relative to the repository root,
   for example `abilities/orders/orders.openapi.yaml`). `abilities: []` when no contract changes.
4. Before writing, run the `overlaps` helper command. When another open `design/*` branch changes the same contract,
   warn the human; they decide. The conflict is resolved later by `/uspec:update`.
5. Validate a contract with a validator when one is installed (for example `spectral lint` for OpenAPI/AsyncAPI,
   `buf lint` for Protobuf). When no validator is available, say explicitly that validation was skipped.

## Template

Use `templates/design.md`. Front-matter holds only `id` (feature id) and `abilities` (list of contract paths).
