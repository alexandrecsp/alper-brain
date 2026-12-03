# BRAIN.md template

The `BRAIN.md` that [`brain-setup`](../SKILL.md) writes into a new brain, and that [`brain-migrate`](../../brain-migrate/SKILL.md) rewrites an older one's prose by.

```markdown
---
layout: 1
---

# Second brain

Our team's notes on our repositories, one fact per file, versioned in git. Notes live in `notes/authored/`, each naming the repositories it bears on in its `repos` line. Each repository's `REPO.md` card sits in `notes/repos/<slug>/`, with what its code does in `notes/repos/<slug>/explored/`. `timeline.json` records every change to them. They follow [the brain format](https://github.com/alexandrecsp/alper-brain/blob/main/skills/brain/references/FORMAT.md). Each machine keeps its own pipeline work, and the notes it has drafted but not yet shared, in `.brain/`, which git ignores.

To join, install the plugin (`/plugin marketplace add alexandrecsp/alper-brain`, then `/plugin install alper-brain@alper-brain`), clone this repository, launch Claude in it and run `/brain-setup`. `/brain-view` shows the notes and the specs. Obsidian can also open this folder as a vault.

You need only this repository, not the code: `/brain-explore` keeps notes on what each repository does, and `/brain-ask <question>` answers from them, saying how old its answer is.

## Repositories
```
