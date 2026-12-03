// Run: node --test skills/brain/scripts/migrate/migrate.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { LAYOUT, layoutProblem, pastPlaceOf } from './layout.mjs'
import { setLine } from './migrate.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const put = (path, text) => { mkdirSync(join(path, '..'), { recursive: true }); writeFileSync(path, text) }
const note = (fm, body = 'A fact.') => `---\n${Object.entries(fm).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}: ${v}`).join('\n')}\n---\n\n${body}\n`
const card = (slug) => `---\nslug: ${slug}\nremote: local only\n---\n\nThe ${slug} repository.\n`
const git = (b, ...args) => spawnSync('git', ['-C', b, ...args], { encoding: 'utf8' })
const node = (script, ...args) => {
  const r = spawnSync(process.execPath, [join(here, script), ...args], { encoding: 'utf8' })
  return { status: r.status, out: r.stdout, err: r.stderr }
}
const migrate = (b, ...args) => node('migrate.mjs', b, ...args)
const read = (b, p) => readFileSync(join(b, p), 'utf8')

// A brain in layout 0, as a teammate's machine holds it: committed notes under repos/ and shared/, with the old types
// and no layers, and this machine's part in .sdd/ with a draft bound for an old path.
const oldBrain = () => {
  const b = mkdtempSync(join(tmpdir(), 'brain-migrate-'))
  git(b, 'init', '-q')
  git(b, 'config', 'user.email', 'test@example.com')
  git(b, 'config', 'user.name', 'Test')
  put(join(b, 'BRAIN.md'), '# Acme brain\n\nNotes live in `repos/<slug>/`.\n')
  put(join(b, '.gitignore'), '.sdd/\n')
  put(join(b, 'repos/api/REPO.md'), card('api'))
  put(join(b, 'repos/web/REPO.md'), card('web'))
  put(join(b, 'repos/api/api-retry.md'), note({ name: 'api-retry', description: 'Retries reuse the key', type: 'gotcha' }, 'A fact. Related: [[invoice-contract]]'))
  put(join(b, 'repos/api/api-flow.md'), note({ name: 'api-flow', description: 'How a charge flows', type: 'concept', explored: 'a1b2c3d' }))
  put(join(b, 'repos/api/explored/api-refunds.md'), note({ name: 'api-refunds', description: 'Refunds within 30 days', type: 'feature', explored: 'a1b2c3d' }))
  put(join(b, 'repos/web/web-theme.md'), note({ name: 'web-theme', description: 'The theme follows the system', type: 'decision' }))
  put(join(b, 'shared/invoice-contract.md'), note({ name: 'invoice-contract', description: 'The invoice event', type: 'contract', repos: '[api, web]' }))
  put(join(b, 'shared/usage-topic.md'), note({ name: 'usage-topic', description: 'Everything on usage', type: 'topic', repos: '[api, web]' }))
  put(join(b, 'shared/.gitkeep'), '')
  git(b, 'add', '-A')
  git(b, 'commit', '-q', '-m', 'Old brain')
  put(join(b, '.sdd/links.json'), '{}\n')
  put(join(b, '.sdd/drafts/api-limits.md'), note({ name: 'api-limits', description: 'Limits per plan', type: 'how-to', layer: 'application', target: 'repos/api/api-limits.md', action: 'record' }))
  return b
}

// What the model does with the items migrate leaves to it: a layer for each note, and the topic deleted.
const settle = (b) => {
  for (const [p, layer] of [['notes/authored/api-retry.md', 'application'], ['notes/authored/web-theme.md', 'application']]) {
    put(join(b, p), setLine(read(b, p), 'layer', layer, ['type']))
  }
  rmSync(join(b, 'notes/authored/usage-topic.md'))
}

test('a dry run prints the plan of every step and writes nothing', () => {
  const b = oldBrain()
  const r = migrate(b, '--dry-run')
  assert.equal(r.status, 0, r.err)
  assert.match(r.out, /^brain folder:\n {2}rename \.sdd\/ to \.brain\/$/m)
  assert.match(r.out, /^ {2}move repos\/api\/api-retry\.md to notes\/authored\/api-retry\.md, adding repos: \[api\]$/m)
  assert.match(r.out, /^ {2}move repos\/api\/api-flow\.md to notes\/repos\/api\/explored\/api-flow\.md$/m)
  assert.match(r.out, /^ {2}retarget draft api-limits\.md from repos\/api\/api-limits\.md to notes\/authored\/api-limits\.md$/m)
  assert.match(r.out, /^note types:\n {2}follows once the steps above have run$/m)
  assert.match(r.out, /^layout: write layout 1 into BRAIN\.md once nothing above is left$/m)
  assert.ok(existsSync(join(b, '.sdd')) && existsSync(join(b, 'repos')) && !existsSync(join(b, 'notes')))
  assert.equal(git(b, 'status', '--porcelain').stdout, '')
})

test('moves a layout-0 brain, leaves judgment to the model, and writes the layout line once nothing is left', () => {
  const b = oldBrain()
  const first = migrate(b)
  assert.equal(first.status, 0, first.err)
  // The rule-decided moves are done: folders, git renames, repos lines, the draft's target, the fixed types and layers.
  assert.ok(!existsSync(join(b, '.sdd')) && existsSync(join(b, '.brain/links.json')))
  assert.match(read(b, '.gitignore'), /^\.brain\/$/m)
  assert.ok(!existsSync(join(b, 'repos')) && !existsSync(join(b, 'shared')))
  assert.match(git(b, 'status', '--porcelain').stdout, /^R {2}repos\/api\/REPO\.md -> notes\/repos\/api\/REPO\.md$/m)
  assert.match(read(b, 'notes/authored/api-retry.md'), /^type: how-to$/m)
  assert.match(read(b, 'notes/authored/api-retry.md'), /^repos: \[api\]$/m)
  assert.match(read(b, 'notes/authored/api-retry.md'), /Related: \[\[invoice-contract\]\]/)
  assert.match(read(b, 'notes/repos/api/explored/api-flow.md'), /^type: concept\nlayer: business$/m)
  assert.match(read(b, 'notes/repos/api/explored/api-refunds.md'), /^layer: business$/m)
  assert.match(read(b, 'notes/authored/invoice-contract.md'), /^layer: application$/m)
  assert.match(read(b, '.brain/drafts/api-limits.md'), /^target: notes\/authored\/api-limits\.md$/m)
  assert.match(read(b, '.brain/drafts/api-limits.md'), /^repos: \[api\]$/m)
  // The rest waits for the model, and the line waits for the rest.
  assert.match(first.out, /^ {2}needs: notes\/authored\/api-retry\.md · layer missing: /m)
  assert.match(first.out, /^ {2}needs: notes\/authored\/web-theme\.md · layer missing: /m)
  assert.match(first.out, /^ {2}needs: notes\/authored\/usage-topic\.md · type topic: delete it/m)
  assert.match(first.out, /^layout: not written while 3 items above need the model/m)
  assert.match(layoutProblem(b), /this brain's layout is 0, the plugin's is 1: run \/brain-migrate$/)

  settle(b)
  const second = migrate(b)
  assert.equal(second.status, 0, second.err)
  assert.match(second.out, /^layout: 1 written into BRAIN\.md$/m)
  assert.match(read(b, 'BRAIN.md'), /^---\nlayout: 1\n---\n\n# Acme brain/)
  assert.equal(layoutProblem(b), null)
  assert.equal(migrate(b).out.trim(), 'Nothing to move')
  assert.equal(migrate(b, '--dry-run').out.trim(), 'Nothing to move')
  const schema = node('../schema.mjs', b)
  assert.equal(schema.status, 0, schema.out + schema.err)
  assert.match(schema.out, /^schema: ok, 6 files checked/m)
})

test('a brain already in layout 1 with no line only takes the line', () => {
  const b = mkdtempSync(join(tmpdir(), 'brain-migrate-'))
  put(join(b, 'BRAIN.md'), '# Brain\n')
  put(join(b, 'notes/repos/api/REPO.md'), card('api'))
  put(join(b, 'notes/authored/api-retry.md'), note({ name: 'api-retry', description: 'X', type: 'how-to', layer: 'application', repos: '[api]' }))
  assert.equal(migrate(b, '--dry-run').out.trim(), 'layout: write layout 1 into BRAIN.md')
  assert.equal(migrate(b).out.trim(), 'layout: 1 written into BRAIN.md')
  assert.equal(layoutProblem(b), null)
})

test('two notes of one name stop the move before any file moves', () => {
  const b = oldBrain()
  put(join(b, 'repos/web/api-retry.md'), note({ name: 'api-retry', description: 'Y', type: 'how-to' }))
  const r = migrate(b)
  assert.equal(r.status, 0, r.err)
  assert.match(r.out, /^ {2}needs: repos\/api\/api-retry\.md, repos\/web\/api-retry\.md · both are named api-retry: rename one/m)
  assert.ok(existsSync(join(b, 'repos/api/api-retry.md')) && !existsSync(join(b, 'notes')))
})

test('a .sdd/ beside a .brain/ moves what .brain/ lacks and leaves each clash to the user', () => {
  const b = oldBrain()
  put(join(b, '.brain/links.json'), '{"api": "C:/api"}\n')
  const r = migrate(b)
  assert.match(r.out, /^ {2}needs: \.sdd\/links\.json · \.brain\/links\.json exists too: ask the user which to keep/m)
  assert.ok(existsSync(join(b, '.brain/drafts/api-limits.md')))
  assert.equal(read(b, '.brain/links.json'), '{"api": "C:/api"}\n')
  assert.match(layoutProblem(b), /run \/brain-migrate$/)
  // The user keeps .brain/'s copy and deletes .sdd/'s: the next run deletes the empty .sdd/, so the layout catches up.
  rmSync(join(b, '.sdd/links.json'))
  assert.match(migrate(b, '--dry-run').out, /^ {2}delete \.sdd\/, which holds nothing$/m)
  migrate(b)
  assert.ok(!existsSync(join(b, '.sdd')))
})

test('stops on a brain ahead of the plugin', () => {
  const b = mkdtempSync(join(tmpdir(), 'brain-migrate-'))
  put(join(b, 'BRAIN.md'), `---\nlayout: ${LAYOUT + 1}\n---\n`)
  const r = migrate(b)
  assert.equal(r.status, 1)
  assert.match(r.err, /update the plugin$/m)
})

test("the brain page reads the plugin's layout", () => {
  const page = readFileSync(join(here, '../../../brain-view/brain.html'), 'utf8')
  assert.match(page, new RegExp(`^const LAYOUT = ${LAYOUT};$`, 'm'))
})

test('places a path of any layout the history holds', () => {
  assert.deepEqual(pastPlaceOf('repos/api/api-retry.md'), { kind: 'authored', slug: 'api', layout: 0 })
  assert.deepEqual(pastPlaceOf('shared/x.md'), { kind: 'authored', slug: null, layout: 0 })
  assert.deepEqual(pastPlaceOf('notes/repos/api/explored/x.md'), { kind: 'explored', slug: 'api', layout: LAYOUT })
  assert.equal(pastPlaceOf('.brain/drafts/x.md'), null)
})
