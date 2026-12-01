# Migrate

`/brain migrate` moves a brain to the layout this plugin reads, and is the one branch that knows an older layout. Every other branch stops on a brain whose layout is behind, with the line that says to run it. Copy before deleting; each step says how to pick up after a stop.

## The layout move

The script `scripts/migrate/migrate.mjs`, beside this skill's `SKILL.md`, moves the files and writes the two layout lines of FORMAT.md's **Layout**, whatever the brain's layout: an older kind (a standalone brain, an embedded brain in the host's `brain/`, a local brain in `.brain-local/`, one with no `notes/`), the one-folder layout, and a clusters brain with no layout line. It removes each leftover snapshot through its clone, moves tracked files with `git mv`, and writes only what is behind. The steps after it need the model or the user, and each one is safe to run again. The whole move is one commit.

1. **Find the folder.** It is the folder holding the old brain's files for a standalone brain, the host for an embedded or local one, and for a one-folder brain the host or the `.brain/` itself. Run `git -C <the old brain's git root> status --porcelain` and stop while it lists a file of the brain: ask the user to commit or discard it. Stop while the brain's `locks/` folder holds a claim a build still keeps: ask whether that build runs. Done when you hold the folder and the old brain has nothing uncommitted and no claim.

2. **Show the plan.** Run `node <the brain skill's folder>/scripts/migrate/migrate.mjs <folder> --dry-run`, which writes nothing. When it prints `Nothing to move`, go on to step 4, since an earlier run may have stopped after the script. Otherwise show the user the plan and ask whether to run it; stop when they decline. A step marked `follows once the step above has run` has its plan once the step above has run. Done when the user has agreed.

3. **Run it.** Run `node <the brain skill's folder>/scripts/migrate/migrate.mjs <folder>`. Done when it exits 0 and the same command with `--dry-run` prints `Nothing to move`.

4. **Set the agent file.** For a brain that was embedded in `brain/` only: the script printed the line to set. Replace the **Brain** line [SETUP.md](SETUP.md)'s step 8 wrote into the host's agent file, the one naming `brain/`, with it, and keep the file's other lines. Done when the host's agent file names `.brain/` in that line and no `brain/` folder, or the brain was not embedded.

5. **Rewrite BRAIN.md.** The script leaves the prose of `BRAIN.md` as it is. Read it, and rewrite each sentence that names an old path, or says what is ignored, to the folders of FORMAT.md's **Layout**. Done when no sentence of `BRAIN.md` names an old path.

6. **Fix the drafts.** The script retargeted each draft of `.local/drafts/` by its `action`. Read each draft's `target` and fix by hand each one that still names `notes/authored/`, `notes/exploration/`, `repos/<slug>/` or `shared/`: a `record` draft's target is the home of its own `repos` line, `notes/repos/<slug>/<name>.md` for one slug, else `notes/shared/<name>.md`; an `update` or `delete` draft's target is the new path of the note it names. Done when each draft's `target` names a path of the clusters layout.

7. **Move each `.sdd/`.** For each repository `.local/repos.json` links, check whether its root holds a `.sdd/` folder. For each one that does, follow **A repository's `.sdd/`** below with its slug. Done when no linked repository holds a `.sdd/` folder, or the user kept it.

8. **Commit.** Commit once, as `Moves the brain to layout <N>`, with `<N>` the plugin's `LAYOUT`, by the `commit` skill, in the git root of the brain's repository: for an embedded brain that is the host, which takes the key the `commit` skill's **Find the key** gives; the others take no key. Stage the new root with `git -C <git root> add -A -- .brain`, and the old paths the move deleted with `git -C <git root> add -u`, since a named path the move deleted makes `git add` fail. For an embedded brain, stage the agent file too. Done when `git -C <git root> status --porcelain` lists no file of the brain, `node <the brain skill's folder>/scripts/check-notes.mjs <brain>` prints `schema: ok` and no line holding `this brain's layout is` (when old notes hold findings, it prints `schema: <n> findings in ...` instead, which absorption owns), and, for a local brain, `git -C <host> check-ignore -q .brain` succeeds.

## A repository's `.sdd/`

Move a repository's old `.sdd/`, from before the brain held the pipeline's work, into the brain, as `<slug>`, the repository's slug. **The layout move**'s step 7 runs it for each linked repository that still holds one.

1. **List what is there.** Read the repository's `.sdd/`: its `settings.json`, each spec folder under `specs/`, and the files under `research/`, `tours/` and `refactors/`. Show the user the specs, each with its title and whether its `spec.md` has a **Landed** or **Abandoned** line, and ask which to move: all of them by default. Done when the user has picked.

2. **Place each spec.** Keep a spec folder's name when no folder in the brain's `.local/specs/` starts with its number. Otherwise give it the next free number in the brain, keeping its slug. Then rename the branches of every picked spec in the repository, a kept folder's too: `git -C <root> branch -m sdd/<old folder>/<name> sdd/<number>/<name>` for each branch `git -C <root> branch --list 'sdd/<old folder>/*'` lists, with `<number>` the number of the folder the spec now has. Done when every picked spec has its folder name in the brain, no two share a number, and `git -C <root> branch --list 'sdd/<old folder>/*'` lists no branch for any of them.

3. **Copy and rewrite.** Copy each picked spec folder to the brain's `.local/specs/<folder>/`, then rewrite its lines by FORMAT.md's **Specs**:
   - `spec.md`: add `**Repos:** <slug>` under its **Key** line; turn a **Base** of `<branch>` into `<slug>@<branch>`; in **Depends on**, rename each spec that step 2 renamed. When it has a **Landed** of `<SHA>`, turn that into `<slug>@<SHA>`, and above it write a **Landings** line holding one entry for all its milestones, in FORMAT.md's form.
   - Its milestones: in the copy, move each milestone folder into `<slug>/`, straight in the spec folder, keeping its name; they are already numbered in order within one repository, so none is renumbered. Give each `milestone.md` a `**Landed:**` line under its **Squash** line, holding the spec's landed SHA when the spec is landed, else `none`.

   Done when every picked spec is in the brain with its lines rewritten and its milestones in their track, and every **Depends on** names a folder that exists.

4. **Copy the reports.** Copy `research/*.md` to the brain's `notes/research/`, `tours/*` and `refactors/*` to `docs/repos/<slug>/`, each name's base followed by `-tour` or `-refactors` and its extension kept, adding a numeric suffix to a name already taken. Done when every file is copied.

5. **Remove the old folder.** Show the user what was copied, then ask whether to delete the repository's `.sdd/`; delete it when they agree, and leave the line in `.git/info/exclude` alone. Done when the user agreed and the folder is gone, or chose to keep it.
