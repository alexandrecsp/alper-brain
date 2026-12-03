---
name: brain-migrate
description: Move a second brain from an older layout to the one this plugin reads, after a script stops with "run /brain-migrate", and move a repository's old .sdd/ into it.
argument-hint: "[@<brain>]"
disable-model-invocation: true
metadata:
  type: process
---

Work in the active brain, by `brain`'s **Active brain**, although every other script stops on a brain this old. This skill and its script, `scripts/migrate/` in the `brain` skill's folder, are the only place that knows an older layout, by [FORMAT.md](../brain/references/FORMAT.md)'s **The open session**. After a stop, run this skill again: each step picks up where the move stopped.

1. **Check the brain is clean.** Run `git -C <brain> status --porcelain`. When it lists a file outside `.brain/` and `.sdd/`, show the user the list. When every file listed sits under `repos/`, `shared/` or `notes/`, or is `BRAIN.md` or `.gitignore`, ask whether an earlier run of this skill left them, and go on when it did. Otherwise ask the user to commit or discard each file, then stop. Done when the status lists nothing outside those two folders, or only what an earlier run left.

2. **Show the plan.** Run `node <this skill's folder>/../brain/scripts/migrate/migrate.mjs <brain> --dry-run`. When it prints `Nothing to move`, go to step 6. Otherwise show the user the plan, with the count of moves rather than every line when a step moves more than 20 files. Ask whether to run it, and stop when the user declines. Done when the user has agreed.

3. **Run it.** Run the same command without `--dry-run`. It moves every file a rule places, and lists each item that needs judgment on a `needs:` line, which says what to do. Settle every `needs:` line, and show the user every decision of the run in one message before you write any. Three kinds need more than their line says:
   - **both are named**: propose a new name for one of the two notes, with its repository's slug as prefix when it names one repository, by FORMAT.md's `name`, else a name that says how it differs. Then rename its file, its `name` line and every `[[link]]` to it.
   - **layer**: read the note, and pick its layer by FORMAT.md's **Layers**. List the picks under two headings, **business** and **application**, each note with its description, so the user can move a note between them.
   - **type topic**: read the topic and each note it links. Fold each fact that no linked note states into the note it bears on, delete the topic, and remove every `[[link]]` to it from the other notes.

   Once the user confirms, write the decisions and run the command again. A run can print new `needs:` lines, since a later step waits for an earlier one: settle them the same way. When a line comes back after you wrote its decision, show it to the user and stop. Done when a run prints `layout: 1 written into BRAIN.md`, or `Nothing to move`.

4. **Rewrite BRAIN.md.** The script changes only `BRAIN.md`'s frontmatter. Rewrite each sentence of its prose that names `repos/` or `shared/` at the brain's root, or `.sdd/`, by [BRAIN-TEMPLATE.md](../brain-setup/references/BRAIN-TEMPLATE.md). Done when no sentence of `BRAIN.md` names those paths.

5. **Commit.** Stage the move with `git -C <brain> add -A -- . ':!.brain' ':!.sdd'`. When nothing is staged, skip the commit; otherwise commit by the `commit` skill, with the title `Moves the brain to layout 1`. Then run `node <this skill's folder>/../brain/scripts/schema.mjs <brain>`. Fix each problem it prints by FORMAT.md's **Notes**, asking the user when the fix changes what a note says, and commit the fixes as `Fixes the notes after the move`. Done when `git -C <brain> status --porcelain` lists nothing outside `.brain/` and `.sdd/`, and `schema.mjs` prints `schema: ok`.

6. **Move each repository's `.sdd/`.** For each slug in `.brain/links.json` whose clone's root holds a `.sdd/` folder, follow [SDD.md](references/SDD.md). Skip a slug whose path does not exist, and report it. Done when no linked clone holds `.sdd/`, or the user chose to keep it.

7. **Hand over.** Report the moves by step, each decision the user confirmed, and each commit's SHA. Say that nothing was pushed, and that `/brain-sync` shares the move and writes the timeline. Tell the user that each teammate runs `/brain-migrate` once after they pull, which moves only their machine's part: its `.sdd/` folder and its drafts. Done when the user has the report.
