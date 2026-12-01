// Run: node --test scripts/brain-migrate-branch.test.mjs
// The brain skill's `migrate` branch: its table row and argument hint, MIGRATE.md's steps, and ABSORB.md owning the note types.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { read, root, section, step } from './reference-text.mjs'

const migrate = read('skills/brain/references/MIGRATE.md')
const move = section(migrate, 'The layout move')
const sdd = section(migrate, "A repository's `.sdd/`")

test('MIGRATE.md holds the eight steps of the branch in order', () => {
  const leads = [...move.matchAll(/^\d+\. \*\*(.+?)\*\*/gm)].map((m) => m[1])
  assert.deepEqual(leads, [
    'Find the folder.',
    'Show the plan.',
    'Run it.',
    'Set the agent file.',
    'Rewrite BRAIN.md.',
    'Fix the drafts.',
    'Move each `.sdd/`.',
    'Commit.',
  ])
})

test('MIGRATE.md stages the new root with git add -A and the old paths with git add -u', () => {
  const commit = step(move, 8)
  assert.match(commit, /`Moves the brain to layout <N>`/)
  assert.match(commit, /add -A -- \.brain`/)
  assert.match(commit, /add -u`/)
})

test('MIGRATE.md step 3 is done by an exit 0 and a dry run that prints Nothing to move, not by a line a step may not print', () => {
  const run = step(move, 3)
  assert.match(run, /Done when it exits 0 and the same command with `--dry-run` prints `Nothing to move`/)
  assert.doesNotMatch(run, /Moved <n> files/)
})

test('MIGRATE.md step 8 is done by the line the note checks print', () => {
  assert.match(step(move, 8), /check-notes\.mjs <brain>` prints `schema: ok` and no line holding `this brain's layout is`/)
})

test("MIGRATE.md renames the branches of every picked spec, a kept folder's too, and leaves none to build's step 1", () => {
  const place = step(sdd, 2)
  assert.match(place, /rename the branches of every picked spec[^.]*a kept folder's too/)
  assert.doesNotMatch(place, /first `\/build`|build's step 1/)
})

test('MIGRATE.md holds no step for old note types', () => {
  assert.deepEqual(migrate.split('\n').filter((l) => /^## Note types|--legacy|gotcha/.test(l)), [])
})

test("ABSORB.md holds the note types' drafts", () => {
  const types = section(read('skills/brain/references/ABSORB.md'), 'Note types')
  assert.match(types, /A `gotcha` becomes a `how-to`/)
  assert.match(types, /A `topic` is deleted/)
})

test("no file points at MIGRATE.md's Note types", () => {
  const files = ['skills', 'agents'].flatMap((d) => readdirSync(join(root, d), { recursive: true }).map((f) => join(d, f)))
  const pointing = files.filter((f) => /\.(md|mjs)$/.test(f) && /MIGRATE\.md\]?(?:\([^)]*\))?'s \*\*Note types\*\*/.test(read(f)))
  assert.deepEqual(pointing, [])
})

test('the argument-hint names migrate', () => {
  const hint = read('skills/brain/SKILL.md').match(/^argument-hint: "(.*)"$/m)?.[1]
  assert.match(hint, /\| migrate\b/)
})

test("the brain skill's table routes migrate to MIGRATE.md", () => {
  const rows = read('skills/brain/SKILL.md').split('\n').filter((l) => l.startsWith('| `'))
  assert.ok(rows.includes('| `migrate` | [MIGRATE.md](references/MIGRATE.md) |'), rows.join('\n'))
})
