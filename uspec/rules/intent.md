# Intent rules (proposal or requirement)

An intent records what we want to do and why. It is the root of everything that follows, so it must be understandable
without any technical background. `type: proposal` comes from the business; `type: requirement` comes from a regulator
or supervisory body and is mandatory.

## Mandatory

1. The measurable value. Name the metric, its current value (baseline), the target value and the date or period when
   it is measured. A statement such as "improve the experience" is not a measurable value.
2. No implementation details: no technologies, protocols, program interfaces, table names, services or UI frameworks.
3. For `type: requirement`: the regulator or document, the clause and the deadline, in the "Regulatory basis" section.
4. One intent describes one desired outcome. When the draft contains several independent outcomes, ask the author to
   split them into separate intents.

## Red flags (remove or move to "Open questions")

- Words that name a mechanism: REST, Kafka, queue, table, microservice, cache, button position, colour.
- Value without a number or without a measurement date.
- Solution disguised as a problem ("we need a new dashboard" instead of "managers cannot see overdue orders").

## Template

Use `templates/intent.md`. Front-matter holds only `id`, `type`, `title`, `tldr`.
`tldr` is one sentence, at most 200 characters.
