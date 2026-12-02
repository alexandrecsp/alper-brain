---
name: brain-link
description: Find this machine's clone of each repository the second brain registers, and record where it is. Use when the user asks to link repositories or clones to the brain.
argument-hint: "[@<brain>]"
metadata:
  type: process
---

Find this machine's clone of each repository the active brain registers, and record its path in the brain's `.brain/links.json`, by [FORMAT.md](../brain/references/FORMAT.md). Linking opens nothing: it tells the pipeline where each clone is, so skills can read it and ask for it to be opened when they change it.

Work in the active brain, by `brain`'s **Active brain**.

1. **Read the cards.** List every `notes/repos/<slug>/REPO.md` with its `remote`, and the brain's `.brain/links.json`. Drop an entry whose path no longer holds a clone matching its card. Done when every registered repository is marked linked or unlinked.

2. **Look for clones.** For each unlinked repository, look in order: the open folders; then the folder holding the brain, and the folders holding the linked clones, each two levels deep, for folders that hold a `.git`. A folder is the repository's clone when it matches the card by FORMAT.md. When two folders match, ask the user which one. Done when every unlinked repository has its clone, or none was found.

3. **Ask for the rest.** List the repositories still unlinked and ask the user for each clone's path, or to clone it now (`git clone <remote> <path>`), or to leave it unlinked. Check that each path given matches its card. Done when every registered repository is linked, or the user left it unlinked.

4. **Write the links.** Write `.brain/links.json`, keeping the entries still valid. Done when the file reads back with every linked repository's path.

5. **Hand over.** Report each repository as linked, with its path, or unlinked. Say that a skill that changes a repository asks for it to be opened (`/add-dir <path>`), and that launching Claude with `--add-dir <path>` opens it from the start. Done when the user has the report.
