---
name: brain
description: The second brain's layout, terms and shared files, and which brain-* skill does what. Use when reading or writing the brain's files, or when unsure which brain-* skill fits.
user-invocable: false
metadata:
  type: reference
---

The **second brain** is a git repository holding the team's notes on many repositories, cloned on each teammate's machine and shared by pull and push, with this machine's pipeline work kept beside them in an ignored `.brain/`. The user works from it: Claude is launched in the brain's folder, with the repositories the work needs open beside it. [FORMAT.md](references/FORMAT.md) gives its layout, the active brain, the repo slug, **registered**, **linked** and **open**, the working repository, the note format and the spec lines. The brain is everything a teammate knows about the repositories, readable without cloning them, so a product owner or a newcomer can ask it too. **Authored** and **explored** notes are defined in FORMAT.md; the user's personal preferences belong in your own memory.

## Skills

Each action on the brain is its own skill. A skill marked **user only** starts from the user's command alone: when the work needs it, name the command to the user.

| Skill | What it does |
|---|---|
| `brain-recall` | Reads the notes on the repositories the work touches. Run it before reading or changing a registered repository's code. |
| `brain-remember` | Drafts a fact the brain should hold, for the next sync. |
| `brain-ask` | Answers a question that crosses repositories, from the notes and the code. |
| `brain-status` | Reports what is in flight, with what needs the user first. |
| `brain-view` | Opens the brain page. |
| `brain-link` | Records where this machine's clones of the registered repositories are. |
| `brain-setup` | **User only.** Clones or creates a brain, and registers repositories in it. |
| `brain-explore` | **User only.** Writes what a repository's code does as explored notes. |
| `brain-sync` | **User only.** Pulls, commits the drafts the user confirms, and pushes. |
| `brain-migrate` | **User only.** Moves a brain from an older layout to the one FORMAT.md describes, and a repository's old `.sdd/` into it. |

## Active brain

Every `brain-*` skill but `brain-setup` and `brain-view` works in the **active brain**, picked by FORMAT.md from the session's working directories and any `@<brain>` argument, and reads or writes no other brain. Name the active brain in every report whenever more than one is open. When none is open, say so by FORMAT.md and stop. Run every git command in the brain as `git -C <brain>`.

## Shared files

Skills across the plugin read these, so they live here:

- [FORMAT.md](references/FORMAT.md): the brain's layout, its terms, the note format and the spec lines.
- [BRIEF.md](references/BRIEF.md): the Context block every sub-agent's brief opens with.
- [PROSE.md](references/PROSE.md): the writing rules for what people read, and their **Check**.
- [RECALL.md](references/RECALL.md): how to read the notes the work needs, followed by `brain-recall` and every skill that reads the domain docs.
- [AREAS.md](references/AREAS.md): how to split a repository into areas, one sub-agent each.
- [THEME.md](references/THEME.md): the look of every HTML page a skill writes.
- `scripts/`: the notes, recall, schema, prose and timeline scripts, and `migrate/`, the only code that knows an older layout. Run one from another skill as `node <that skill's folder>/../brain/scripts/<name>.mjs`.
