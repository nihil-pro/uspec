# Spec rules

A spec fixes the observable behaviour of the system: what happens in response to an event or an action, not the
mechanism that makes it happen. It satisfies an intent fully or partly. Each feature has exactly one source intent.

## The key rule (replaceability test)

If the technical solution cannot be replaced by another mechanism without changing the spec, the spec has crossed the
boundary of its responsibility and is incorrect. Apply this test to **every scenario and every NFR**:

> Could a different mechanism produce the same observable result without editing this sentence?

- "When event A happens, the user sees a notification with the text B." - spec.
- "The event arrives over WebSocket, the notification is shown in the bottom-right corner." - design; not allowed.

Red-flag terms (outside the "External interfaces" section): protocols and transports (HTTP, WebSocket, gRPC, Kafka),
storage vocabulary (table, column, index, cache, queue, topic), frameworks and libraries, class or service names,
JSON field names, screen coordinates, status codes of our own API.

## Scenarios

- Form: `Когда <event or action> -> Тогда <observable result>` (translate the keywords to the artifact language).
- Numbered `S-1 ... S-n`. The number is a stable reference: the design maps its error codes and components to it.
- The error and exception paths are separate scenarios, not footnotes of the happy path.
- One scenario, one reaction. Split a scenario that contains "and then" chains of unrelated results.
- State preconditions inside the "Когда" part; do not leave implicit state.

## External interfaces

The protocol and data format of an external system we do not control is an already-made technical decision, so it may
be described here, and only here, and only as far as our behaviour depends on it.

## Non-functional requirements (NFR)

NFRs are part of the spec. They are collected as the last phase, after the scenarios are approved. Every row of the
table has an item, a value, how it is verified, or an explicit `N/A` with a reason. Items to walk through: response
time, throughput, availability, data volume and retention, security and access, audit, usability/accessibility,
compatibility, observability, recoverability. Never leave an item silently out.

## Impact on other specs

List existing specs the current one can affect (shared actors, shared events, conflicting behaviour), with one line of
reason each. Specs themselves are read by the `uspec-impact-scan` agent; do not read all specs in the main context.

## Template

Use `templates/spec.md`. Front-matter holds only `id` (feature id) and `intent` (the single source intent id).
