# Spec rules
A spec fixes the observable behaviour of the system: what happens in response to an event or an action, not the mechanism that makes it happen. 
It satisfies an intent fully or partly. Each spec has exactly one source intent.

## The key rule
If the technical solution cannot be replaced by another mechanism without changing the spec - the spec is wrong.
Apply this test to **every scenario and every NFR**: Could a different mechanism produce the same observable result without editing this sentence? If the answer is "no" – the spec must be rephrased.
- When event "A" happens, the user sees a notification with the text "B" - correct.
- The event arrives over WebSocket, the notification is shown in the bottom-right corner - incorrect; not allowed.

## Red flags
- Protocols and transports: HTTP, WebSocket, gRPC, Kafka etc.;
- Storage vocabulary: table, column, index, cache, queue, topic;
- Frameworks and libraries;
- Api details: JSON field names, status codes, class or service names.

## Scenarios
- Form: `Когда <event or action> -> Тогда <observable result>`, written in Russian.
- Numbered `#1 ... #n`. The number is a stable reference: the design maps its error codes and components to it.
- The error and exception paths are separate scenarios, not footnotes of the happy path.
- One scenario, one reaction. Split a scenario that contains "and then" chains of unrelated results.
- State preconditions inside the "Когда" part; do not leave implicit state.
- Scenarios related to the "user interface" must use scoping (named regions), in the same way the user's narrow their attention

## External interfaces
The protocol and data format of an external system we do not control is an already-made technical decision, so it may be described here, and only here, and only as far as our behaviour depends on it.

## Non-functional requirements
NFRs are part of the spec. Every row of the table has an item, a value, how it is verified, or an explicit `N/A` with a reason. 
Items to walk through: response time, throughput, availability, data volume and retention, security and access, audit, usability/accessibility, compatibility, observability, recoverability. Never leave an item silently out.

## Impact on other specs
List existing specs the current one can affect (shared actors, shared events, conflicting behaviour), with one line of reason each. Specs themselves are read by the `uspec-impact-scan` agent; do not read all specs in the main context.