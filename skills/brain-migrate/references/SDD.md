# A repository's `.sdd/`

The repository branch of [`brain-migrate`](../SKILL.md): move one repository's old `.sdd/` into the brain's `.brain/`, as `<slug>`, the repository's slug. It changes the repository, so open it first by [FORMAT.md](../../brain/references/FORMAT.md)'s **The working repository**.

1. **List what is there.** Read the repository's `.sdd/`: each spec folder under `specs/`, and every other file. Leave out a spec when a folder in the brain's `.brain/specs/` ends with its slug and its `spec.md` has a **Repos** line naming `<slug>`: an earlier run copied it. Show the user the other specs, each with its title and whether its `spec.md` has a **Landed** or **Abandoned** line, and ask which to move: all of them by default. Done when the user has picked.

2. **Place each spec.** Keep a spec folder's name when no folder in the brain's `.brain/specs/` starts with its number. Otherwise give it the next free number in the brain, keeping its slug, and rename its branches in the repository: `git -C <root> branch -m sdd/<old>/<name> sdd/<new>/<name>` for each branch `git -C <root> branch --list 'sdd/<old>/*'` lists. Done when every picked spec has its folder name in the brain, and no two share a number.

3. **Copy and rewrite.** Copy each picked spec folder to the brain's `.brain/specs/<folder>/`, then rewrite its lines by FORMAT.md's **Specs**:
   - `spec.md`: add `**Repos:** <slug>` under its **Key** line; turn a **Base** of `<branch>` into `<slug>@<branch>`; in **Depends on**, rename each spec that step 2 renamed. When it has a **Landed** of `<SHA>`, turn that into `<slug>@<SHA>`, and above it write a **Landings** line holding one entry for all its milestones, in FORMAT.md's form.
   - Its milestones: in the copy, move each milestone folder into `milestones/<slug>/`, keeping its name, and delete its **Repo** line. Give each `milestone.md` a `**Landed:**` line under its **Squash** line, holding the spec's landed SHA when the spec is landed, else `none`, and a `**Builds after:** None` line under its **Done when** line when it has none.

   Done when every picked spec is in the brain with its lines rewritten and its milestones in their track, and `node <brain-migrate's folder>/../build/scripts/sdd.mjs state <folder> --brain <brain> --no-git` prints no `problems` key and no dependency with `found: false`.

4. **Copy the reports.** Copy every file under `research/`, its folders included, to the brain's `.brain/research/`, and `refactors/*` to `.brain/refactors/<slug>/`, adding a numeric suffix to a name already taken. Done when every research and refactor file is copied.

5. **Remove the old folder.** Show the user what was copied, and every other file left in `.sdd/`, which deleting `.sdd/` deletes with it: its `tours/`, since the brain holds no tours, and anything else. Then ask whether to delete the repository's `.sdd/`. Delete it when they agree, and leave the line in `.git/info/exclude` alone. Done when the user agreed and the folder is gone, or chose to keep it.
