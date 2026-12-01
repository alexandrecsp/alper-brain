// Run: node --test scripts/setup-sync-and-docs.test.mjs
// What setup, sync, the brain format reference and docs/STRUCTURE.md say about the layout lines and the move: setup writes both lines and stops on a brain that is behind, no skill but `/brain migrate` offers the move.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { read, section, step } from './reference-text.mjs'

const setup = read('skills/brain/references/SETUP.md')

test("setup's BRAIN.md template holds a layout line beside kind", () => {
  const template = section(setup, 'BRAIN.md template')
  assert.match(template, /```markdown\n---\nkind: standalone\nlayout: <LAYOUT>\n---/)
})

// The bullet of step 1 that starts with the given words.
const bullet = (start) => setup.split('\n').find((line) => line.startsWith(`   - ${start}`))

test('setup writes .local/config.json with the layout line when it creates a brain', () => {
  assert.match(bullet('To create:'), /`<path>\/\.brain\/\.local\/config\.json`[^.]*`\{ "layout": <LAYOUT> \}`/)
})

test("setup's clone step writes the local layout line only when BRAIN.md's line equals the plugin's, and writes nothing else", () => {
  const clone = bullet('To clone:')
  assert.match(clone, /no `\.local\/` yet[^.]*`<path>\/\.brain\/\.local\/config\.json`[^.]*`\{ "layout": <LAYOUT> \}`[^.]*when `BRAIN\.md`'s `layout` line is the plugin's `LAYOUT`/)
  assert.match(clone, /When the line is another number or missing, write nothing: the check of this step then prints its line, and setup stops there\./)
})

test("setup runs the check on a clone after the clone step ran, and shows the line it prints, ahead or behind, and stops", () => {
  assert.match(step(setup, 1), /check-notes\.mjs <brain>`[^:]*after the clone bullet below[^:]*: when it prints a line that starts `<file>: this brain's layout is`, show it to the user and stop/)
})

test('setup plans the move for a folder holding an old brain before any clone, create, embed or local offer', () => {
  const one = step(setup, 1)
  const plan = /run `node <the brain skill's folder>\/scripts\/migrate\/migrate\.mjs <folder> --dry-run` on each open folder[^.]*no brain[^.]*and on the primary working directory's git root/
  assert.match(one, plan)
  assert.ok(one.search(plan) < one.indexOf('ask whether to clone'), 'the plan check comes after the offer')
  assert.match(one, /exits 0 and prints a line that starts `Step:`, show the plan, say the folder holds a brain in an old layout that `\/brain migrate` there moves, and stop[^]*exits 1 with `holds no brain`, go on/)
})

test('setup offers no layout move', () => {
  assert.deepEqual(setup.split('\n').filter((line) => /MIGRATE\.md|The layout move|offered the move|offer the move/.test(line)), [])
})

test("setup holds no step on a repository's .sdd/, and its steps run 1 to 10 in order", () => {
  const leads = setup.split('\n').filter((line) => /^\d+\. \*\*/.test(line)).map((line) => line.match(/^(\d+)\. \*\*/)[1])
  assert.deepEqual([setup.includes('.sdd/'), leads.join(',')], [false, '1,2,3,4,5,6,7,8,9,10'])
})

test('sync step 2 offers no layout move and still runs the --legacy script and absorption', () => {
  const two = step(read('skills/brain/references/SYNC.md'), 2)
  assert.deepEqual(
    [/MIGRATE\.md|layout move|old layout/.test(two), /`--legacy`/.test(two), /Absorb an old note/.test(two)],
    [false, true, true],
  )
})

const format = read('skills/brain/references/FORMAT.md')

test('the format reference describes the layout line of BRAIN.md beside kind', () => {
  assert.match(section(format, 'Layout'), /`BRAIN\.md` holds `kind` and `layout` frontmatter lines/)
})

test('the format reference describes the layout field of .local/config.json', () => {
  assert.match(section(format, 'Settings'), /`\.local\/config\.json`[^\n]*also holds a `"layout"` field/)
})

test('the format reference holds no sentence on older brains and no rule that a skill offers the move', () => {
  assert.deepEqual(format.split('\n').filter((line) => /Older brains|old layout|offers the move|layout move/i.test(line)), [])
})

test('STRUCTURE.md names the note history service as the one reader of old paths outside the migrate module', () => {
  const line = read('docs/STRUCTURE.md').split('\n').find((l) => l.startsWith('- **The shared brain paths know the current layout only.**'))
  assert.match(line, /`brain-history\.service\.mjs`[^.]*the one reader of old paths outside `skills\/brain\/scripts\/migrate\/`/)
})
