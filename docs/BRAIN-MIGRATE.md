# Brain migrate: one owner for every old shape

**Status:** proposed, 2026-12-01, for [REFACTOR.md](REFACTOR.md)'s item 4. Nothing built. Where it and the skills disagree, the skills win.

The user decided, 2026-12-01, that every skill and script reads only the current shape of a brain, and that one new branch, `/brain migrate`, is the only code and prose that knows an older one. This note designs that branch: what it moves, how a reader knows a brain is current, and what gets deleted.

## What is old today

Each old shape, where the knowledge of it lives now, and whether it still has a user. "Users" was checked on this machine on 2026-12-01: the brains beside this repository, and `sdd state` on every spec in them.

| Shape | Scope | Detected by | Moved by | Kind of move | Users |
|---|---|---|---|---|---|
| A brain at a repository's root, in `brain/`, in `.brain-local/`, or with no `notes/` (`standalone`, `embedded`, `local`, `legacy`, `sdd`) | shared | `oldLayoutOf` in `shared/brain-paths.mjs` | `migrate-layout.mjs`, MIGRATE.md's **The layout move** | script, then the agent file's line and `BRAIN.md`'s prose by hand | `demo-brain` is `sdd` |
| `one-folder`: `notes/authored/`, `notes/exploration/`, `repos/<slug>/REPO.md`, a root `specs/` | shared and local | `oldLayoutOf` | the same, its second move | script | none found |
| Old note types: `gotcha`, `topic`, a `layer` line that repeats its type or is missing | shared | `recall.mjs --legacy` | MIGRATE.md's **Note types**, offered by SYNC.md step 2 | drafts the user approves | not checked |
| Old term notes and mirrors | shared | `recall.mjs --legacy` | ABSORB.md's **Absorb an old note** | drafts the user approves | not checked |
| A repository's own `.sdd/`, from before the brain held the pipeline | repository | SETUP.md step 6 | MIGRATE.md's **A repository's `.sdd/`** | the user picks the specs, then a copy | not checked |
| A flat spec, before tracks | local | `sdd state`'s `layout: flat` | MIGRATE.md's **Tracks**, run by build step 1 | judgment and branch renames | **none**: all 6 specs use tracks |
| A ticket's cross-track **Depends on**, before **Builds after** | local | `sdd state`'s `migrate` | MIGRATE.md's **Builds after**, run by build step 1 | edit | **none** |
| Spec branches named by the whole folder, before the spec number | repository | `sdd/git.mjs`'s `rename` | build step 1 | `git branch -m` | **none** |
| `oneFolderPaths`: build reading a `one-folder` brain in place | local | `sdd/spec-folder.mjs` | (reads, does not move) | — | none |

## Design

### 1. Two version lines, not one

A brain has two kinds of state, and they move apart: what git shares (`BRAIN.md`, cards, notes, docs) and what each machine keeps (`.local/`: specs, drafts, links). A teammate who pulls a migrated brain still holds their own `.local/` in the old shape. So:

- `BRAIN.md`'s frontmatter gets `layout: <N>` beside `kind`, for the shared state. A `migrate` that moves the shared state writes it, and the commit carries it to the team.
- `.local/config.json` gets `"layout": <N>`, for this machine's state. A `migrate` writes it on each machine.

`shared/brain-paths.mjs` holds the one constant `LAYOUT`, the current number. Start it at `1` for the clusters layout as it stands.

### 2. Readers check, never sniff

`shared/brain-paths.mjs` exports one check, such as `layoutProblem(root)`. It reads both lines and returns `null` when both equal `LAYOUT`, and otherwise one line: `this brain's layout is <n or missing>, the plugin's is <LAYOUT>: run /brain migrate`. Every script entry that opens a brain calls it and exits with that line. In the prose, FORMAT.md's **The open session** says once: when a script prints that line, show it to the user and stop.

`oldLayoutOf` and every other detection of an old shape move out of `shared/` and into the migrate module. `shared/` then knows only the current layout, which is what STRUCTURE.md already says it should hold.

A brain that is in the clusters layout today has no `layout` line, so it fails the check once. Its `/brain migrate` finds nothing to move and only writes the two lines. That is one command per brain and per machine, once, and it buys a check with no sniffing.

### 3. `/brain migrate`: ordered steps from N to N+1

`skills/brain/scripts/migrate/` holds the module. Its command line:

```
node migrate.mjs <folder> [--dry-run]
```

It finds the brain's shape (the old detection lives here now), then runs a registry of steps in order. Each step is `{ from, to, scope: 'shared' | 'local', detect(folder), run(folder) }`. The layout before any `layout` line is `0`. `--dry-run` prints the plan, each step with what it moves; a run prints `Moved <n> files.` per step and writes the line of each scope it moved. Run twice, the second run prints `Nothing to move`, so a stop at any point resumes by running it again.

The steps for the first version:

| Step | From → to | Scope | Today's code it absorbs |
|---|---|---|---|
| Move into `.brain/` | 0 (an older kind) → 0 (`one-folder`) | shared | `migrate-layout.mjs`'s first move |
| Clusters | 0 (`one-folder`) → 0 (clusters) | shared and local | `move-to-clusters.mjs`, `remove-snapshots.mjs` |
| Stamp | 0 (clusters) → 1 | shared and local | (new) writes the two lines |

A later layout change adds a step `1 → 2` in the same change that moves the readers to layout 2, and nothing anywhere else.

### 4. Judgment after the script

Some moves need the model or the user, and stay out of the script. The `migrate` reference runs them after the script, in this order, each one resumable:

1. The agent file's **Brain** line, for a brain that was embedded in `brain/`.
2. `BRAIN.md`'s prose that names an old path.
3. The drafts' `target` lines that still name an old path.
4. Old note types, old term notes and mirrors: written as drafts by today's **Note types** and **Absorb an old note**, then consolidated by SYNC.md's **Consolidate**, so the user approves them as today.
5. A repository's `.sdd/`: today's **A repository's `.sdd/`**, for each linked repository that still holds one.

Then one commit, `Moves the brain to layout <N>`, by the `commit` skill, as **The layout move**'s step 8 commits today.

### 5. What is deleted

- From `build`: step 1's three migration bullets (`rename`, `layout: flat`, `migrate`).
- From `sdd`: `oneFolder`, `oneFolderPaths`, `readTracks`'s flat reading, `brainOf`'s old branch in `sdd/spec-folder.mjs`; `rename` in `sdd/git.mjs`; `layout` and `migrate` in `sdd/spec-state.mjs`; `agent-context.mjs`'s `one-folder` walk; and their tests.
- From the references: MIGRATE.md's **Tracks** and **Builds after**, since no spec uses those shapes (see **What is old today**); FORMAT.md's flat-layout paragraph and its **Older brains** sentence; the offers in SETUP.md steps 1 and 6 and SYNC.md step 2, each replaced by the one stop rule of design 2.
- From `recall.mjs`: `--legacy` moves into the migrate module.

### 6. One exception: the note history

`server/application/services/brain-history.service.mjs` reads `notes/authored/` and `notes/exploration/` in **past commits**, so a note's history runs back past the clusters move. That is reading the past, not an old brain: every brain's git history keeps those paths forever. It stays, named in STRUCTURE.md as the one reader of old paths outside `migrate`.

## Tests

One fixture per old shape, built by a script under `skills/brain/scripts/migrate/`, as `migrate-layout.test.mjs` builds them today. For each: `migrate.mjs` moves it, `check-notes.mjs` prints `schema: ok`, `layoutProblem` returns `null`, and a second run prints `Nothing to move`. One more test: every script entry that opens a brain exits with the stop line on a brain with no `layout` line.

## Decisions (user, 2026-12-01)

1. **The spec-shape steps go.** Flat specs, a cross-track **Depends on** and old branch names are deleted, not moved into `migrate`, as design 5 lists.
2. **The `layout` line is required.** A brain in the clusters layout with no line fails the check once, and its `/brain migrate` only writes the two lines.
3. **`demo-brain` was migrated**, by today's **The layout move**, on 2026-12-01: commit `17db1e3` in that repository.

## What migrating `demo-brain` taught

- **A real bug, found only on a real brain.** In the oldest layout a note took its repository from its folder, `repos/<slug>/`. The first move dropped it, so all 10 single-repository notes landed in `notes/shared/`. The tests passed because their fixture notes held one line and no frontmatter, and one test even expected the wrong home. Fixed in `6d55ab7`, test-first. For the **Tests** below: each fixture holds real notes, with frontmatter, of each type the old layout had.
- **`git add -A -- <paths>` fails on a path the move deleted** (`BRAIN.md`, once moved), and stages nothing. **The layout move**'s step 8 names "every path the plan listed, old and new": stage the new root with `git add -A -- .brain` and the old paths with `git add -u` instead.
- **The note types stay for `sync`.** After the move, `check-notes.mjs` still lists 15 findings: `gotcha` and `topic` types, missing `layer` lines, and names without their repository's prefix. They are the judgment step (design 4, step 4), drafts the user approves.

## Order of the work

1. The two lines, `LAYOUT`, `layoutProblem`, and the stamp step, with tests. Nothing else changes yet.
2. Move `oldLayoutOf`, `migrate-layout.mjs`, `move-to-clusters.mjs`, `remove-snapshots.mjs` and `--legacy` into the migrate module behind `migrate.mjs`.
3. Write the `migrate` branch of the `brain` skill (by `write-for-agents`), from MIGRATE.md's kept sections; add it to the skill's table and `argument-hint`.
4. Put `layoutProblem` in every script entry and the one stop rule in FORMAT.md; delete design 5's list.
5. `node scripts/check.mjs`; the build evals before and after step 4, since it changes `build` (run by the user).
