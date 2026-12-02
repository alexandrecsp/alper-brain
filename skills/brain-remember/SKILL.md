---
name: brain-remember
description: Draft a fact into the second brain, for the next sync to share. Use when the user asks to remember something, when another skill hands you facts to record, or when you learn a gotcha, decision or contract that a repository itself does not record.
argument-hint: "<fact> [@<brain>]"
metadata:
  type: process
---

Work in the active brain, by `brain`'s **Active brain**.

## Record

Write each fact as a **draft** by [FORMAT.md](../brain/references/FORMAT.md)'s **Drafts**, without stopping the work to ask:

1. **Find its home.** Look for a note or draft already covering it with [RECALL.md](../brain/references/RECALL.md)'s script, querying the fact's words. A draft already covering it takes the new fact into its own text. When an authored note covers it, the draft is its `update`; when only an explored note does, the draft is a new authored note holding only the reason or trap that note lacks, linking it. A note the fact makes untrue gets its draft by FORMAT.md's **When a note stops being true**. It goes in `notes/authored/`, its `repos` naming every repository the fact holds for, and linked to its related notes. A note on a repository the brain does not register waits for `/brain-setup`: say so and leave it out. Done when each fact has its draft's `target` and `action`.
2. **Draft it.** Write each draft into `.brain/drafts/` in plain prose, by [PROSE.md](../brain/references/PROSE.md), with its `aliases` by FORMAT.md, and check the drafts you wrote by its **Check** and by `node <this skill's folder>/../brain/scripts/schema.mjs <brain> <draft>...`, which holds each draft's frontmatter to FORMAT.md. Tell the user in one line per draft its name and description, then once that `/brain-sync` consolidates and commits the drafts. Done when each fact sits in exactly one draft, the checks print `prose: ok` and `schema: ok`, and the user has been told.

Every draft waits for `/brain-sync`: the brain's notes are committed there only. This skill writes authored notes only; what the code does reaches the brain through `/brain-explore`.
