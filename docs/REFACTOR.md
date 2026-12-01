# Refactor: what to change, in order

**Status:** proposed, 2026-12-01, at `30dd3f5`. Nothing built yet. Where it and the skills disagree, the skills win.

This is a handoff. It tracks five changes and one assumption to check, ranked by impact. Each item gives its evidence, the change, what "done" means, and its status. Update the **Status** of an item when its work starts or lands, and add the commit.

The claims below were read from the tree at `30dd3f5`: file sizes, `skills/build/SKILL.md`, `skills/brain/SKILL.md`, the git history and the eval baselines. No eval was run to produce them.

## Tracker

| # | Change | Status | Commits |
|---|---|---|---|
| 1 | Move build's event loop into `sdd step` | open | |
| 2 | Split the UI from the pipeline and the brain | open | |
| 3 | Flatten the brain page's server | open | |
| 4 | Move every migration into `/brain migrate` | built and landed 2026-12-01 as spec 007; the build evals after it are the user's run | `001194e`, `6d55ab7`, `c594a25` |
| 5 | Cut agent-facing prose by what agents read | open | |
| A | Remove the read-only Bash fallbacks, after the eval environment can write | eval writes fixed; baseline 1.00 on every build case, 2026-12-01; next, remove the fallbacks (with item 1) | `93170d8`, `7444940` |
| G | Add evals for the `brain` skill | open | |
| F | Find the script test that fails now and then in `check.mjs` | waiting on the next failure; the brain's draft `alper-brain-git-clone-test-flake` already names server tests that fail under load on Windows | |

## 1. Move build's event loop into `sdd step`

**Evidence.** `skills/build/SKILL.md` is about 3,900 words. It describes a state machine in prose: Phase, Locks, slots, the closing queue, resume, Drain. `sdd` already derives half of it (`state`, `next`, `dispatch`, `verify`, `squash`, `land`). The orchestrator model still runs the other half from English. `build-resume-squash` scores between 0.40 and 1.00 on unchanged code (see the `wsl-evals` memory), which is the model misreading the procedure.

**Change.** Add `sdd step <spec-folder> [--report <file>]`. It reads the state and the last report, and prints exactly one next action as JSON, for example:

- `{"do":"dispatch","agent":"builder","background":true,"brief":"<path>","line":"Build this ticket."}`
- `{"do":"ask","questions":[...]}`
- `{"do":"skill","skill":"review-changes","args":{...}}`
- `{"do":"run","command":"<suite>","then":"step --report <out>"}`
- `{"do":"wait","running":[...]}` / `{"do":"stop","report":"<hand-over text>"}`

The skill shrinks to a loop: run `sdd step`, do the action, pass its result back. Phase, slots, the queue, locks and Drain move into code with unit tests.

**Constraint.** Only the session dispatches sub-agents, and only the model asks the user, so `sdd step` returns actions and never performs them. Design the interface first by `code-design`'s DESIGN-IT-TWICE before writing code.

**Done when** `build/SKILL.md` is under about 800 words, the loop's rules are covered by `node --test`, and the build evals score at or above their baseline (run by the user, see **Checks**).

## 2. Split the UI from the pipeline and the brain

**Evidence.** The plugin holds three products: the spec pipeline (`write-spec`, `write-tickets`, `build`, `open-pr`…), the second brain (`brain` and its scripts), and a UI: Agent Watcher (`hooks/`, about 1,150 lines), `skills/brain/page/brain.html` (2,943 lines) and `server/`. The UI changes at a different pace: many recent commits touch only the page or the pane.

**Change.** Move the pane, the page and the server into a second plugin, such as `alper-brain-ui`, which reads the brain through `shared/`. At minimum, release them on their own version line.

**Open question.** How the second plugin reaches `shared/` without a package step: a copy checked by a test (as `shared/brain-paths-copies.test.mjs` already does), or one plugin that depends on the other's install path.

**Done when** a change to the page or the pane needs no version bump of the pipeline plugin.

## 3. Flatten the brain page's server

**Evidence.** `server/` holds 66 non-test files for 1,479 lines, about 22 lines per file, under domain/application/infrastructure with ports and use-cases. `docs/STRUCTURE.md` **Departures** rejects the hexagon for the scripts because "layers would add files without adding a seam a test needs". The same holds for a local, single-user server.

**Change.** Merge it into about six files: entry, HTTP routes, brain reads, git reads, history, config. Keep one seam where a test needs a fake (git, most likely). Update `docs/STRUCTURE.md`'s Folders, Names and Departures.

**Done when** `server/tests/` passes unchanged and the file count is under about 10.

## 4. Move every migration into `/brain migrate`

**Evidence.** The layout moved at least twice in four weeks (flat → tracks; one folder → clusters). What remains to support old layouts: `skills/brain/scripts/migrate/`, `skills/brain/references/MIGRATE.md`, `oneFolderPaths` in `skills/build/scripts/sdd/spec-folder.mjs`, `layout: 'flat'` and `rename` in `sdd/spec-state.mjs` and `sdd/git.mjs`, and three migration bullets that open build's step 1.

**Decision (user, 2026-12-01).** Every skill and script targets the final layout only. One new branch, `/brain migrate`, is the only place that knows an older shape: its one job is to move an old brain to the current model.

**Today, six places know old shapes:** `SETUP.md` (steps 1 and 6), `SYNC.md` step 2 (with `RECALL.md`'s `--legacy` and `ABSORB.md`'s **Absorb an old note**), build step 1 (`layout: flat`, `migrate`), `sdd/spec-folder.mjs` (`oneFolderPaths`) and `sdd/git.mjs` (`rename`), `shared/brain-paths.mjs` (detects each old layout), and `FORMAT.md` (the flat layout beside the current one).

**Change.**

1. **A version line.** `BRAIN.md` gets a `layout: <N>` line, written by `SETUP.md` and by `migrate`. Detection becomes one read. A brain with no such line is "older than every version"; only `migrate` sniffs what it is.
2. **Readers do not migrate.** Every skill and script that finds a `layout` lower than the current one, or none, stops with one line: "run `/brain migrate`". That check lives once, in `shared/brain-paths.mjs`. It also stops the silent failure: an old brain read by the current paths reads as empty, and recall and build go on with no notes and no specs.
3. **`/brain migrate`** runs ordered steps, each from layout N to N+1, until the brain is current. Its scope is every old shape: the brain's layout, a spec's layout (flat → tracks, a ticket's cross-track **Depends on** → **Builds after**), note types (old terms and mirrors), a repository's `.sdd/`, and the spec branches in linked repositories (`rename`). A shape it leaves out stays in a reader, which defeats the item.
4. **Script first, then judgment.** A script moves the files and branches. Then the model proposes the drafts that need the user (MIGRATE.md's **Note types**, ABSORB.md's old notes) through `.local/drafts/`, as `sync` consolidates them today.
5. **Delete the rest.** Remove the old-shape branches from the six places above, build step 1's three migration bullets, and `FORMAT.md`'s description of old layouts. `MIGRATE.md` becomes the reference of `/brain migrate` alone.

**Tests.** One fixture per old version under `skills/brain/scripts/migrate/`: `migrate` moves it to the current layout, and `check-notes.mjs` passes on the result.

**Done when** `/brain migrate` is the only reader of an old shape, and every other skill and script stops on one with the line above.

## 5. Cut agent-facing prose by what agents read

**Evidence.** Skills, references and agents hold about 71,000 words. `skills/brain/references/FORMAT.md` alone holds about 5,100. `brain` has 20 references. `scripts/check-refs.mjs` exists because cross-references break, which shows how tangled they are.

**Change.** Measure first. `scripts/measure-agent-tokens.mjs` measures sub-agents' context, not which references a skill opens: extend it, or add a measure, to count `Read` calls on `skills/**/references/*.md` across transcripts. Then cut or merge the references that are never read, and split `FORMAT.md` by its readers.

**Done when** the word count drops by a target the user sets after the measure, and `check.mjs` passes.

## A. Remove the read-only Bash fallbacks, after the eval environment can write

**Evidence.** The "Bash cannot write: use Edit" fallbacks, the `not written:` lines, and `sdd dispatch`'s inline Context block fallback came from the WSL eval sandbox (EROFS, and ENOENT on mkdir), per the `wsl-evals` memory.

**Decision (user, 2026-12-01).** Only the eval sandbox has a Bash that cannot write. The test harness is shaping the product, so the fallbacks go.

**Order matters.** Fix the eval environment first. If the fallbacks go while the sandbox still refuses Bash writes, `build-ticket` and `build-milestone` fall back to 0.00, as at `c4290a5` (2026-11-22), and every later eval stops telling a regression from the sandbox.

1. Make the eval runs able to write through Bash. Research, 2026-12-01, from https://code.claude.com/docs/en/plugin-evals.md and https://code.claude.com/docs/en/sandboxing.md: in `claude plugin eval`, granted Bash is always sandboxed, and "writes are confined to the run's workspace". No `case.yaml` field and no CLI flag changes the sandbox. User and project settings do not load in a run, so `sandbox.filesystem.allowWrite` cannot help. The docs name no fix for the WSL2 `Read-only file system` error. So:
   1. Diagnose first: `evals/env-sandbox-writes/` (tag `env`) runs `probe.sh` from sandboxed Bash, which prints OK or FAIL for each kind of write a build makes, then the mounts behind the workspace, `.git` and `/tmp`. **Result, 2026-12-01, WSL2 (kernel 6.18), Claude Code 2.1.330, bubblewrap 0.11.1:** every write fails with `Read-only file system` (the workspace, its `.git`, `$HOME` and `$TMPDIR`), except a write straight into `/tmp`. The run's workspace, home and temp folder all sit under `/tmp/claude-eval-<id>/`, and the sandbox mounts each of them `ro`. On the WSL host, `/tmp` is its own `tmpfs` mount, while `$HOME` is on ext4; inside the sandbox, `/tmp` is a fresh private `tmpfs`. So the hypothesis: the sandbox cannot bind a writable path that sits on the host's separate `/tmp` mount. On GitHub's `ubuntu-24.04`, `/tmp` sits on the root ext4, which would explain why CI was never seen to fail.
   - **Confirmed, same day:** with `TMPDIR=$HOME/eval-tmp` set for `claude plugin eval`, the run's folder lands on ext4, and every write passes: files, folders, a dot folder, `.git` (branch, checkout, a new repository), `$HOME` and `$TMPDIR`. The one failure was the probe's own bare `git add -A`: the sandbox puts special files for protected shell configs (`.bash_profile`) in the workspace, and git refuses to stage them. The skills stage named paths, so they are not affected; the probe now does the same. A grader or a fixture that runs a bare `git add -A` or `git add .` in a run will fail.
   2. **Apply the fix. Done, 2026-12-01:** `evals/README.md`'s **Where they run** gives the `TMPDIR` rule and `env-sandbox-writes`; that case then scored 1.00 under WSL2, every probe `OK`. The CI workflow needs no change: on `ubuntu-24.04`, `/tmp` sits on the root filesystem.
   3. Reconsider the graders that `3f20bb4` moved off git results: with writes back, a grader can read a commit, a squash or a landing again. Keep the ones that grade calls; add git ones only where a call cannot show the result.
2. Run the build evals on the current tree in that environment, `TMPDIR=~/eval-tmp ... --tag build --runs 2`: that is the new baseline (run by the user). Expect the scores to move, since builders now commit for real; a case that drops is first a grader to read, not a skill regression.
   **Done, 2026-12-01,** at `7444940`, Claude Code 2.1.330, `--runs 2 -j 2`, $8.28 in 11 minutes: every build case 1.00, except `build-resume-squash` 0.75 in both runs. Its trace shows the agent landed the track (`landed: demo 001`), but through `node $S land $D --track demo`, which the grader's `sdd\.mjs\S*\s+land` missed. The grader now matches the command's arguments (`\sland\s+\S+\s+--track`), and matches one call in each of the two traces, so the baseline is **1.00 on every build case**. Its old 0.40 to 0.875 swings came from writes that failed and from this pattern, not from the skill.
3. Remove the fallbacks from `build/SKILL.md` (**State**, **Locks**, step 10), `LAND.md` and `sdd` (`not written:`, the inline Context block).
4. Run the evals again (run by the user) and compare with step 2.

Done with item 1, this work shrinks: most of the fallback prose sits in the build loop that `sdd step` replaces.

## G. Add evals for the `brain` skill

**Evidence.** `brain` is the largest skill, and none of the nine eval cases covers it. They cover `build`, `write-tickets` and `commit`.

**Change.** Add cases for the branches most used: `recall`, `remember`, `explore`. Write them by `evals/README.md`.

## F. Find the script test that fails now and then in `check.mjs`

**Evidence.** On 2026-12-01, at `30dd3f5` with only docs and an eval case added, `node scripts/check.mjs` failed once in five runs on Windows, in **script tests**, with an `assert.strictEqual` of `actual: 1, expected: 0` (an exit code, most likely). The other four runs passed. `check.mjs` prints only the last 30 lines of a failing check, which cut the test's name.

**Change.** Run the script tests in a loop until one fails, with the full output kept: `node --test <files>` from `check.mjs`'s list, or `node --test --test-reporter=tap`. Find the test, then fix its cause by the `diagnose` skill (a race on a port, a temp folder, or git timing are the usual ones in `server/tests/`). A gate that fails at random trains everyone to rerun it.

**Done when** the test is named, its cause is fixed, and 20 runs in a row pass.

**Second sighting, 2026-12-01, after spec 007:** `script tests` failed once, right after a change to an eval grader alone, then passed 9 runs in a row. Its name was lost again, this time to a `grep` on `check.mjs`'s output. Next time, keep `check.mjs`'s whole output.

**Progress, 2026-12-01.** The script tests then passed 15 runs in a row, under the load of an eval run, so the cause sits outside the tests' own code. The cut name had a second cause: `node --test` prints the `spec` reporter, whose `test at <file>:<line>` sits above a long stack, beyond the last 30 lines. `check.mjs` now prints a failing run from its `failing tests:` summary, so the next failure names its test. One candidate, not confirmed: `server/tests/server-process.support.mjs`'s `freePort()` closes a port before the test binds it, and `node --test` runs files in parallel, so another file can take that port in between. When the next failure names a `server/tests/` test, bind port `0` and read the port back instead.

## Keep

- Zero-dependency Node, with no `package.json`.
- Tests beside the file they test.
- `scripts/check.mjs` as the one gate.
- One skill per folder.

## Checks

- Before handing over any change: `node scripts/check.mjs`.
- After renaming a heading or a bold lead: `node scripts/check-refs.mjs`.
- After changing build's Phase table: `node scripts/check-phases.mjs`. Item 1 removes or moves that table, so update `check-phases.mjs` with it.
- Before and after items 1 and 4, which change `build`: the evals, by `evals/README.md`. **The user starts them.** No agent starts a paid run on its own.

## Suggested order

1. **A**, steps 1 and 2: make the eval environment write, and take a new baseline. Every later change to `build` is measured against it.
2. Item 4: `/brain migrate` and the version line, then the readers cut down. It shrinks what item 1 must carry.
3. Item 1: design `sdd step`, then build it, with no read-only fallbacks (**A**, steps 3 and 4, fold into it).
4. Items 3 and 2, in that order: flattening first makes the move smaller.
5. Item 5, then **G**.
