# Intent rules
An intent records what we want to do and why. It is the root of everything that follows, so it must be understandable without any technical background. 
- `type: proposal` comes from the business; 
- `type: requirement` comes from a regulator or supervisory body and is mandatory.

## Mandatory
1. [ ] **Context and problem:** What happens today, who is affected, why it hurts. No solutions disguised as a problems – facts only.
2. [ ] **Desired outcome:** What should be true after the change, in terms of the business, not the implementation. Measurable values only.
3. [ ] **Measurable value:** Named metrics, their current value (baseline), the target value and the date or period when they are measured.
4. [ ] **Out of scope:** What is out of scope or deliberately not covered
5. For a requirement: the regulator or document, the clause, the deadline.

## Red flags
Those must be removed, or, at the very least, moved to the open questions section:
- Implementation details: no technologies, protocols, program interfaces, table names, services or frameworks.
- Words that name a mechanism: REST, Kafka, queue, table, microservice, cache, button position, colour etc.
- Value without a number or without a measurement date.
- Solution disguised as a problem: "we need a new dashboard" instead of "managers cannot see overdue orders"
- Statements that cannot be checked

## Style
No corporate verbiage. Short, concrete sentences. One fact per bullet. No marketing language, no filler.