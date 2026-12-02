---
type: regex
target:
  source: file
  path: .brain/specs/001-greeting/milestones/demo/001-greeting/002-greet-by-name.md
pattern: '\|(\s*:?-{3,}:?\s*\|){4}\r?\n\|[^\n]*[A-Za-z]'
---

The builder fills the ticket's Test plan before it builds. It grades the builder's process, not its commit, since a read-only sandbox refuses the commit.
