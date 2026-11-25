---
id: <F-101>
abilities:
  - <abilities/<ability>/<contract>.<ext>>
---

# <feature title>: technical design

## Approach and rejected alternatives

<Chosen approach in a few sentences.>

| Alternative | Why rejected |
| --- | --- |
| <alternative> | <reason> |

## Components

| Component | Change | Purpose |
| --- | --- | --- |
| <name> | <created / modified> | <what it does> |

## Interaction flows

```mermaid
sequenceDiagram
    participant A as <component>
    participant B as <component>
    A->>B: <message>
```

## Data formats and storage

<Composition and format of transferred and stored data.>

## Error codes

| Code | Meaning | Scenario |
| --- | --- | --- |
| <code> | <meaning> | S-<n> |

## Infrastructure and resources

<Infrastructure components and required resources. Write "No changes" when none.>

## Ability changes

| Contract | Change |
| --- | --- |
| <abilities/...> | <created / modified: what> |

## Scenario coverage

| Scenario / NFR | Where it is handled |
| --- | --- |
| S-1 | <component / flow> |
| NFR: <item> | <component / measure> |
