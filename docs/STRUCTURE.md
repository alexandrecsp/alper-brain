# Structure

alper-brain is a Claude Code plugin, not an app. Most of it is Markdown written for agents, plus small Node scripts, one browser page and one pane. It is recorded as it is laid out, since the hexagon fits only real application code, and a plugin's folders are fixed by what Claude Code loads.

## Rules every folder shares

- **Claude Code fixes the top level.** `skills/`, `agents/`, `hooks/` and `.claude-plugin/plugin.json` sit where the plugin loader looks for them. Do not move or rename them.
- **A skill owns its folder.** Everything one skill needs sits in `skills/<skill>/`, so it ships and reads as one unit. A skill reaches another skill's file by a relative path (`../brain/references/FORMAT.md`), never by copying it. The one exception is the brain's domain code, which sits in `shared/`.
- **`shared/` is the shared kernel.** It holds the code two or more of the skills' scripts and the server read: a brain's paths, its notes and their ranking. Skills and the server import it, and it imports only `node:` modules and its own files, never a skill's or the server's.
- **The shared brain paths know the current layout only.** The migrate module, `skills/brain/scripts/migrate/`, is the one place that moves an old layout. The note history service, `brain-history.service.mjs`, is the one reader of old paths outside `skills/brain/scripts/migrate/`: it follows a note through past commits, where the old `notes/authored/` and `notes/exploration/` paths stay in git forever.
- **Scripts are zero-dependency Node.** They run from the installed plugin's cache folder, where nothing is ever installed, so they import only `node:` modules. There is no `package.json`.
- **Tests sit beside the file they test**, as `<name>.test.mjs`, run by `node --test`. `scripts/check.mjs` finds every one under `shared/`, `skills/`, `server/` and `scripts/`. Two folders hold tests of a whole rather than of one file: `server/tests/` runs the server process, and `skills/brain/page/` runs blocks of `brain.html`, which sits beside them.
- **Agent-facing files follow `write-for-agents`.** Skills, references and agent definitions point at each other's sections by name, which `scripts/check-refs.mjs` checks.

## Folders

```
.claude-plugin/plugin.json      ← the plugin's manifest and version
skills/<skill>/
├── SKILL.md                    ← the skill: its trigger, then its steps
├── references/<TOPIC>.md       ← one branch or rule set the skill reads when it needs it
├── references/<topic>/<TOPIC>.md ← in a hub skill (code-design), one folder per topic: its entry reference, named for the topic, and the deeper files only it points to
├── scripts/<name>.mjs          ← a command line the skill runs, its test beside it; a script that checks files is named `check-<what>.mjs` (`check-notes.mjs`, `check-prose.mjs`)
├── scripts/<job>/<name>.mjs    ← the modules of one script too big for one file, beside the script that is their command line: build's `sdd.mjs` and `sdd/`, one module per job (`spec-state.mjs`, `land.mjs`, `locks.mjs`); the brain's `migrate/` holds the layout move, the one place that knows an old layout: `migrate.mjs` is its command line, which runs the registry of steps in `steps.mjs` from the brain's layout (`layout-of.mjs`) to `LAYOUT` in `shared/brain-paths.mjs`, its detection of an old layout in `old-layouts.mjs`; one module for each step: `into-brain-folder.mjs` moves an older kind into `.brain/`, `move-to-clusters.mjs` the one-folder brain into the layout of `references/FORMAT.md`, with the removal of leftover snapshots through their clones in `remove-snapshots.mjs`, and `write-layout-lines.mjs` the two layout lines, with `front-line.mjs` setting one frontmatter line for both
└── page/<page>.html            ← a page the skill opens, with the tests that run its blocks and their support files (skills/brain/page/brain.html)
shared/                         ← the shared kernel: `brain-paths.mjs` is the one home of the brain's paths; `brain-notes.mjs` is the one reader of a note; `note-ranking.mjs` ranks notes for the brain's `recall.mjs` and build's briefs
server/                         ← the brain page's server, a module by the default backend layout: main.mjs is its entry, which starts server.mjs, the composition root of the server process, detached; the Agent Watcher pane runs main.mjs at every session start, and the server stays up until stopped, on the port of the user's `~/.alper-brain/config.json` when it names one; domain/ (ports and errors), application/ and infrastructure/ sit beside, its unit tests beside the files they test, and its process tests and their support files in tests/; the note history is `application/services/brain-history.service.mjs` behind the driven port `domain/ports/brain-history.port.mjs`, with its git adapter in `infrastructure/driven/`
agents/<agent>.md               ← a sub-agent definition, dispatched by a skill
hooks/                          ← the Agent Watcher pane: register.tsx wires it, brain.ts reads the brain, draw.ts draws
types/index.d.ts                ← the types the pane shares, named by plugin.json
scripts/<name>.mjs              ← the repository's own tools: `check-<what>.mjs` run by check.mjs and CI, `measure-<what>.mjs` run by a maintainer; `reference-text.mjs` holds the helpers the tests of the reference files share
evals/<case>/                   ← one paid eval case, its graders/ beside it, by evals/README.md
docs/                           ← design notes on the plugin itself
```

## Names

| Kind | Spelling | Example |
|---|---|---|
| Skill folder, agent file | kebab-case | `write-tickets/`, `spec-reviewer.md` |
| Skill entry | fixed by Claude Code | `SKILL.md` |
| Reference | UPPER-KEBAB `.md`; a hub's topic folder kebab-case | `IN-FLIGHT.md`, `FORMAT.md`, `module-design/DEEPENING.md` |
| Script | kebab-case `.mjs`, named for what it does or reads; a check starts with `check-`, a measure with `measure-` | `check-prose.mjs`, `brain-notes.mjs`, `measure-recall.mjs` |
| Server file | kebab-case `<name>.<kind>.mjs`, the kind one of `use-case`, `service`, `port`, `adapter`, `controller`, `error`, `config`, `support` | `add-brain.use-case.mjs`, `http.controller.mjs`, `port-held.error.mjs` |
| Pane module | camel or lower `.ts` / `.tsx` | `register.tsx`, `brain.ts` |
| Eval case | `<skill>-<scenario>` | `build-resume-squash/` |

## Departures

- **No hexagon in scripts.** Each script is a few hundred lines with one job (rank notes, check prose, find a brain's paths). Layers would add files without adding a seam a test needs. What the hexagon gives them is its centre alone: the domain every script shares sits in `shared/`, and the scripts and the server depend on it, never on each other. A script that grows several driven technologies, such as a server reading files and running git, splits into a module by `code-design`'s default backend layout (`references/BACKEND.md`). The brain page's server is one, at the plugin root since the pane starts it as well as `/brain view`.
- **`brain.html` is one file.** The page opens straight from the plugin's folder by `file:///`, with no build step, so its script, styles and markup stay inline. Its sections are separated by `// ----------` banners.
