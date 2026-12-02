---
name: to-spec
description: Turn the current conversation into a spec and its milestones of tracer-bullet tickets, one track per repository, saved in the brain's .brain/specs/ after one approval. Also amends a spec that already has tickets.
argument-hint: "[spec-id] [--amend]"
disable-model-invocation: true
metadata:
  type: process
---

Turn the current conversation and your understanding of the codebase into a **spec**, and break its work into **milestones**, each a group of **tickets**, in one **track** per repository the work changes, by [FORMAT.md](../brain/references/FORMAT.md)'s **Specs**. The user approves both together, once.

The spec is **synthesis**: it states only what the conversation settled. What it left to you (the seams, the pattern choices when it never weighed patterns, the dependencies, the key, the cut), you propose and the user approves before you write. A decision the conversation left open goes under Further Notes as an open question.

A milestone is an increment that leaves the code working and tested once its last ticket lands, and it builds in its track's repository, since it is built, checked and squashed inside one git history with one suite. The tracks build side by side, a milestone starting once it is ready, by `build`'s **Tracks**. A ticket is a **tracer bullet**. A track's tickets are built one at a time in number order, so each builds only on its track's tickets numbered before it, and its **Depends on** names exactly which ones. Tracks meet only at milestones: a milestone builds on another track's milestones through its **Builds after**.

The spec folder lives in the active brain's `.brain/specs/`, and a spec can change several repositories, each registered in the brain, by FORMAT.md. When no brain is open, say so by FORMAT.md and stop.

## Start

- **No argument:** write a new spec and its tickets from the conversation, by every step of **Process**.
- **A `[spec-id]`:** find its spec folder by [SPEC-ID.md](references/SPEC-ID.md).
  - With no `milestones/` folder, its `spec.md` is written and only its tickets are missing. Take `spec.md` as settled: run **Gather context** for its **Repos**, skip **Settle the dependencies**, **Sketch the seams** and **Record patterns**, and show at **Get one approval** the breakdown, plus each decision the cut needed that `spec.md` does not hold. With `--amend`, say there is nothing to amend yet, and go on.
  - With a `milestones/` folder, follow [AMEND.md](references/AMEND.md) when the user passed `--amend` or asked to change the spec. When the user asked for a rewrite and every ticket is still `todo`, replace the whole `milestones/` folder by **Process**. Otherwise report the folder and stop.

## Asking the user

Ask before **Get one approval** only when the work cannot go on without the answer:

- which repositories the work changes, when the conversation leaves one unclear;
- a repository the work changes that is not registered or not linked: ask the user to run `/brain-setup` with it open, or `/brain-link`, and stop;
- a **possible** overlap that IN-FLIGHT.md reports.

Every other decision waits for **Get one approval**, with your recommendation.

## Process

1. **Gather context.** Name the repositories the work changes, the spec's **Repos**: the ones the conversation settled, else by [RECALL.md](../brain/references/RECALL.md)'s **Pick the repositories**. Each must be registered and linked, since the cut reads its code: check this before anything else. A repository the work only reads (a consumer whose interface stays compatible, a neighbour) stays out of **Repos**, may be unlinked, and is planned from its notes alone, its explored notes standing in for its code. Read each repository's [domain docs](../model-domain/references/DOMAIN-DOCS.md), which recall the brain's notes; without a glossary, use the terms the conversation settled. Then dispatch one `alper-brain:scout` per repository in **Repos**, all in one message, its brief opening with the Context block by [BRIEF.md](../brain/references/BRIEF.md) (**Works in** its repository, read only, **Spec** the spec folder when there is one, **Writes** nothing), with a paragraph of the settled What and How, and this brief: "In this repository only, report: every module the work builds or changes, by its glossary name, with the interfaces that change and the modules that call them; every call site of each changed interface, grouped by package or directory; the existing tests that reach each module's behaviour, with the suite each runs in, and one or two that new tests should copy; each interface the work touches that this repository offers to or calls from another repository, with that repository; any change that would make the later work easier (**prefactoring**); and any module too large or tangled for one agent to change in one fresh context. Cite each fact with its `path:line`." When the conversation already read a repository's code, read what is missing yourself instead of sending its scout; read a repository that is not open by its path. Done when you can name every module the work builds or changes, each with its repository; every scout's report answers every item, or says none, re-dispatching a scout whose report leaves one out; and you hold the paths of the notes recall read and each changed contract with its consumers.

2. **Settle the dependencies.** Follow [IN-FLIGHT.md](references/IN-FLIGHT.md) for the modules and changed contracts from step 1; when the conversation already ran it, take its findings and check only the modules and contracts it did not cover. Each overlapping spec is a **dependency**: this spec is built after it lands. For each dependency, list the **assumptions** this spec makes about its planned state, each naming the repository or contract it is about: an interface, a seam, a behaviour, a term. Done when every dependency has its assumptions, and every possible overlap is settled with the user as a dependency or not.

3. **Sketch the seams.** Pick the seams where tests will prove the feature works. Each seam sits in one repository and runs in one of its suites (its card's `unit` or `e2e`), since each milestone checks itself in one repository. Prefer existing seams to new ones, and the highest seam that still reaches the behaviour; propose a new seam at the highest point you can. A changed contract gets a seam on each side, by [CONTRACTS.md](../tdd/references/CONTRACTS.md): in the producer, one proving it offers the new shape (and still the old, while consumers migrate), and in each consumer, one proving it handles the shape. Fewer is better; one per repository is ideal. Done when every behaviour discussed is reachable from a listed seam, every repository in **Repos** has at least one, and each seam names its repository and suite.

4. **Record patterns.** Take the pattern choices the conversation settled, including a decision that none is needed. When the conversation never weighed patterns, invoke the `codebase-patterns` skill and choose them by its rules. Done when each choice has its Pattern, Where and Why, or the spec states that none is needed.

5. **Cut the tracks.** Give each repository in **Repos** its track, and number the track's milestones `001` upwards, in order. Each milestone delivers one increment you can verify with a check the builder can run in its repository, and builds only on its track's earlier milestones and on the other tracks' milestones its **Builds after** names. Give a milestone a **Builds after** for each milestone of another track whose built code its work calls or reads; a migrate builds against the shape the spec pins instead, beside its expand, by CONTRACT-CHANGE.md. Cut at those waits: when only a milestone's later work needs another track's milestone, split it there, so its earlier work builds without waiting. Prefactoring goes in the first milestone of its track. When the work changes an interface one repository offers another (an API, event, queue or shared schema), sequence it by [CONTRACT-CHANGE.md](references/CONTRACT-CHANGE.md). Done when every user story is finished by exactly one milestone (the one whose landing makes it work end to end), every repository in **Repos** has its track, and every interface the work changes between repositories (each changed contract, each contract note the domain docs surfaced) is cut by CONTRACT-CHANGE.md: a migrate milestone for every consumer the spec or the note names, each with a **Lands after** naming the expand, and the contract milestone, when kept, with a **Lands after** naming every migrate; every milestone whose work needs another track's built code has a **Builds after** naming that track's milestone, and waits on nothing more; and no two milestones wait on each other, through **Builds after** and each track's number order. A consumer missing from **Repos** is a question for **Get one approval**: add it, or keep the interface compatible.

6. **Draft tickets.** Split each milestone into tracer bullets:

   - Each ticket is a tracer bullet through every layer it needs in its milestone's repository (schema, API, UI, tests). Where its path crosses into another repository, it stops at that interface, which is its seam.
   - Each ticket is verifiable when it lands, through a seam from step 3.
   - Each ticket fits one fresh context window.
   - Prefactoring tickets come first.

   A mechanical change that breaks call sites across the codebase at once cannot land as a tracer bullet; sequence it by [WIDE-REFACTOR.md](references/WIDE-REFACTOR.md).

   Number each track's tickets `001` upwards, continuing across its milestones rather than restarting. Give each ticket its **Depends on**: the tickets of its own track it builds on directly, by number. A ticket that needs another track's built code sits in a milestone whose **Builds after** names that code's milestone; when it does not, move the ticket, or add the **Builds after** and recheck step 5's cut. Done when every user story is covered by some ticket's acceptance criteria, every Design Patterns row is copied into the ticket that builds its Where, every criterion names its seam, and every **Depends on** names only lower-numbered tickets of its own track.

7. **Get one approval.** Show the user, in this order:

   1. **The decisions**, each with your recommendation:
      - the repositories, each marked linked, or read from its notes
      - the seams, each with its repository, its suite, and what it catches
      - the pattern choices you made in step 4
      - the dependencies, each with its assumptions
      - each changed contract with its consumers and its proposed shape, pinned as [SPEC-TEMPLATE.md](references/SPEC-TEMPLATE.md)'s API contracts line asks, or why it cannot be pinned before the producer is built, which goes under Further Notes as an open question
      - the open questions, each with your recommended answer: one a ticket builds on is settled now, and the rest may stay open
      - when a repository's card sets a `commitKeyPattern`, the spec's **key** (the optional prefix every commit for this spec carries, such as `FUNC-1234`), shaped as FORMAT.md's **Key** line holds it
   2. **The breakdown**, grouped by track, each track's milestones in order: each milestone's increment, check, **Builds after** and **Lands after**, then its tickets in order, each with its title, what it delivers, and its **Depends on**. Then how the tracks run, by [`build`'s **Tracks**](../build/SKILL.md): which milestones wait on another track's, through **Builds after**, and the order the bases take them in, by **Builds after** and **Lands after**. Then one coverage line per user story and Design Patterns row, naming the tickets that build it.
   3. **The questions:**
      - Does each milestone boundary mark a meaningful increment, and does each leave every repository working, including the ones that call a changed interface, in whatever order the repositories deploy? For each contract change: the questions [CONTRACT-CHANGE.md](references/CONTRACT-CHANGE.md) sets (its unpinned shapes, and whether its contract milestone stays in this spec).
      - Should any ticket or milestone be merged (too fine) or split (too coarse)?
      - Do the dependencies hold: does each milestone need exactly the milestones its **Builds after** names, and each ticket exactly the tickets its **Depends on** names?

   When the user changes something, redo the work from the first step it touches, then show the approval again with the changes marked: a new repository from **Gather context**, its link check included; a seam, pattern, dependency or contract from the step that settles it; the breakdown alone from **Cut the tracks**. Done when the user approves the decisions and the breakdown together; every open question a ticket builds on is settled; every changed contract's shape is pinned, or the user has said why it cannot be; and the key line's entries each fully match their repository's pattern, or the user gave none.

8. **Write the files.** For a new spec, create its folder in the brain, `.brain/specs/NNN-<slug>/`: `NNN` is one past the highest folder number already there (starting at `001`), and `<slug>` is the spec title in kebab-case. Write `spec.md` by [SPEC-TEMPLATE.md](references/SPEC-TEMPLATE.md); for a spec already written, write into its Further Notes only the answers settled at the approval. Write the milestones and tickets by [TEMPLATES.md](references/TEMPLATES.md):

   ```
   .brain/specs/NNN-<slug>/
   ├── spec.md
   └── milestones/
       └── <repo-slug>/                  ← one track per repository
           └── NNN-<milestone-slug>/
               ├── milestone.md
               └── NNN-<ticket-slug>.md   ← one per ticket
   ```

   Write every file in plain prose, by [PROSE.md](../brain/references/PROSE.md), and check `spec.md` and the `milestones/` folder by its **Check**. Then run `node <this skill's folder>/../build/scripts/sdd.mjs state <spec-folder> --no-git`. Done when the check prints `prose: ok` and `sdd` prints no `problems`; every section of `spec.md` is filled from the conversation and steps 1 to 7, and every diagram slot in every file holds its diagram; the spec holds together: every module-map module sits in a repository, those marked `new` or `changed` only in **Repos**; every arrow crossing a repository's edge with a changed interface appears under API contracts with its consumers and its pinned shape, or with an open question in Further Notes saying why its shape is not pinned; every repository in **Repos** has a seam; every **Depends on** entry has its Relies On bullets; every milestone folder has its `milestone.md` and at least one ticket; and the user has the spec folder's path, `/add-dir <root>` for each repository in **Repos** not open in this session, and the next step, `/build <spec-id>` to build every milestone and land the spec.
