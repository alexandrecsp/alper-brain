Replace each section's guidance with its content. The first four sections are the `What` (the outcome, from the user's perspective); the next four are the `How` (the mechanism).

```markdown
# <Spec title>

**Repos:** <the slugs of the repositories this spec changes, such as `billing-api, web-app`>

**Key:** <the key line the user gave, shaped by FORMAT.md's **Key**, or "None">

**Depends on:** <the folder names of the specs this one is built after, such as `003-invoice-export, 005-tax-rules`, or "None">

**Brain notes:** <the absolute paths of the second-brain notes this spec relies on, or "None">

## Problem Statement

The problem the user is facing, from the user's perspective.

## Solution

The solution to the problem, from the user's perspective. Then its **journey**, by [DIAGRAMS.md](DIAGRAMS.md).

## User Stories

A long, numbered list of user stories, covering every aspect of the feature:

1. As a <actor>, I want <feature>, so that <benefit>.

For example:

1. As a mobile bank customer, I want to see the balance on my accounts, so that I can make better informed decisions about my spending.

## Out of Scope

What this spec deliberately leaves out.

## Implementation Decisions

Open with the **module map**, by [DIAGRAMS.md](DIAGRAMS.md). Then the implementation decisions that were made, such as:

- The modules that will be built or modified, and the interfaces that change
- Technical clarifications from the developer
- Architectural decisions
- Schema changes
- API contracts, each naming every other repository that consumes it and, for a changed one, pinning its new shape precisely enough for a consumer to fake it: the route, event, queue message or schema, each field with its type and whether it is optional, and the shape it replaces
- Specific interactions

Describe modules and interfaces by name and behaviour; file paths and code snippets go stale.

## Relies On

For each dependency, the assumptions this spec makes about its planned state, one bullet each: an interface, a seam, a behaviour, a term, with the repository it sits in, or the contract when it is an interface between repositories. `/build` checks each one against that repository's landed code before it builds. Without dependencies, write "None".

- `<dependency folder>` · `<repo slug or contract note>`: <assumption>

## Testing Decisions

- The seams the user confirmed, each as `<repo slug>` · `<unit|e2e>`: the seam, and what it catches.
- What makes a good test here: external behaviour through the seam, never implementation details.
- Prior art: similar tests already in the codebase.

## Design Patterns

One row per pattern the user confirmed, as the `codebase-patterns` skill records them. When none is needed, write "None needed."

| Pattern | Where | Why |
|---|---|---|

## Further Notes

Anything else about the feature, including the decisions the conversation left open, as open questions.
```
