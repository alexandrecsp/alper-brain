// Run: node --test shared/brain-paths.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import * as sharedPaths from './brain-paths.mjs'
import { LAYOUT, brainOfSpec, findBrain, kindOf, layoutProblem, layoutsOf, nameOf, noteHome, pathsOf, specFolderOf } from './brain-paths.mjs'

const put = (path, text = '') => { mkdirSync(join(path, '..'), { recursive: true }); writeFileSync(path, text) }
const folder = () => mkdtempSync(join(tmpdir(), 'brain-layout-')).split('\\').join('/')
const git = (cwd, ...args) => {
  const r = spawnSync('git', ['-C', cwd, ...args], { encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
}

test('gives every path of the clusters layout under a .brain root', () => {
  const root = '/work/api/.brain'
  const c = pathsOf(root)
  assert.deepEqual(
    {
      root: c.root, brainMd: c.brainMd, gitignore: c.gitignore, repos: c.repos, card: c.card('api'),
      notes: c.notes, repoNotes: c.repoNotes('api'), sharedNotes: c.sharedNotes, domainNotes: c.domainNotes, research: c.research,
      docs: c.docs, repoDocs: c.repoDocs('api'), sharedDocs: c.sharedDocs, prototypes: c.prototypes,
      local: c.local, config: c.config, reposJson: c.reposJson, drafts: c.drafts, specs: c.specs,
      snapshots: c.snapshots('api'), explore: c.explore, locks: c.locks, handoff: c.handoff,
    },
    {
      root, brainMd: `${root}/BRAIN.md`, gitignore: `${root}/.gitignore`, repos: `${root}/repos`, card: `${root}/repos/api.md`,
      notes: `${root}/notes`, repoNotes: `${root}/notes/repos/api`, sharedNotes: `${root}/notes/shared`, domainNotes: `${root}/notes/domain`, research: `${root}/notes/research`,
      docs: `${root}/docs`, repoDocs: `${root}/docs/repos/api`, sharedDocs: `${root}/docs/shared`, prototypes: `${root}/docs/prototypes`,
      local: `${root}/.local`, config: `${root}/.local/config.json`, reposJson: `${root}/.local/repos.json`, drafts: `${root}/.local/drafts`,
      specs: `${root}/.local/specs`, snapshots: `${root}/.local/snapshots/api`, explore: `${root}/.local/explore`,
      locks: `${root}/.local/locks`, handoff: `${root}/.local/handoff`,
    },
  )
})

test('sends a note of one repository to its folder and any other note to notes/shared/', () => {
  const root = '/work/api/.brain'
  assert.deepEqual(
    [noteHome(root, ['api']), noteHome(root, ['api', 'web']), noteHome(root, [])],
    [`${root}/notes/repos/api`, `${root}/notes/shared`, `${root}/notes/shared`],
  )
})

test('sends a term to notes/domain/ whatever its repos line, and keeps the repos rule for every other type', () => {
  const root = '/work/api/.brain'
  assert.deepEqual(
    [noteHome(root, ['api'], 'term'), noteHome(root, ['api', 'web'], 'term'), noteHome(root, ['api'], 'concept'), noteHome(root, ['api', 'web'], 'contract')],
    [`${root}/notes/domain`, `${root}/notes/domain`, `${root}/notes/repos/api`, `${root}/notes/shared`],
  )
})

test('finds the .brain folder of a folder holding .brain/BRAIN.md', () => {
  const f = folder()
  put(join(f, '.brain/BRAIN.md'), '---\nkind: standalone\n---\n')
  assert.equal(findBrain(f), `${f}/.brain`)
})

test('finds the same brain from the .brain folder itself', () => {
  const f = folder()
  put(join(f, '.brain/BRAIN.md'), '---\nkind: standalone\n---\n')
  assert.equal(findBrain(`${f}/.brain`), `${f}/.brain`)
})

test('finds no brain in a folder holding none', () => {
  assert.equal(findBrain(folder()), null)
})

test('reads the kind line of BRAIN.md', () => {
  const kinds = ['standalone', 'embedded', 'local'].map((kind) => {
    const root = `${folder()}/.brain`
    put(join(root, 'BRAIN.md'), `---\nname: x\nkind: ${kind}\n---\n\n# Brain\n`)
    return kindOf(root)
  })
  const bare = `${folder()}/.brain`
  put(join(bare, 'BRAIN.md'), '# Brain\n')
  const odd = `${folder()}/.brain`
  put(join(odd, 'BRAIN.md'), '---\nkind: shared\n---\n')
  assert.deepEqual([...kinds, kindOf(bare), kindOf(odd)], ['standalone', 'embedded', 'local', null, null])
})

test('names a brain after its remote\'s last segment without .git', () => {
  const names = ['git@github.com:acme/team-brain.git', 'https://github.com/acme/team-brain.git', 'https://github.com/acme/team-brain/'].map((url) => {
    const f = folder()
    put(join(f, '.brain/BRAIN.md'), '# Brain\n')
    git(f, 'init', '-q')
    git(f, 'remote', 'add', 'origin', url)
    return nameOf(`${f}/.brain`)
  })
  assert.deepEqual(names, ['team-brain', 'team-brain', 'team-brain'])
})

test('names a brain without a remote after the folder holding .brain', () => {
  const f = folder()
  put(join(f, '.brain/BRAIN.md'), '# Brain\n')
  git(f, 'init', '-q')
  assert.equal(nameOf(`${f}/.brain`), basename(f))
})

test('gives the brain root three levels above a spec folder', () => {
  assert.equal(brainOfSpec('/work/api/.brain/.local/specs/002-one-brain-folder'), '/work/api/.brain')
})

const SPEC = '/work/api/.brain/specs/003-x'

test('gives the spec folder of a spec path', () => {
  assert.equal(specFolderOf(`${SPEC}/spec.md`), SPEC)
})

test('gives the spec folder of a track path', () => {
  assert.equal(specFolderOf(`${SPEC}/milestones/api`), SPEC)
})

test('gives the spec folder of a milestone path', () => {
  assert.equal(specFolderOf(`${SPEC}/milestones/api/001-m/milestone.md`), SPEC)
})

test('gives the spec folder of a ticket path', () => {
  assert.equal(specFolderOf(`${SPEC}/milestones/api/001-m/001-t.md`), SPEC)
})

test('gives the spec folder of a flat-layout ticket path, and of a Windows path', () => {
  assert.deepEqual(
    [specFolderOf(`${SPEC}/milestones/001-m/001-t.md`), specFolderOf('C:\\specs\\app\\.brain\\specs\\003-x\\milestones\\001-m\\001-t.md')],
    [SPEC, 'C:/specs/app/.brain/specs/003-x'],
  )
})

test('exports no oldLayoutOf: the shared brain paths know the current layout only', () => {
  assert.equal('oldLayoutOf' in sharedPaths, false)
})

test('gives the clusters paths for a root of any name', () => {
  const p = pathsOf('/work/api')
  assert.deepEqual([p.specs, p.config, p.reposJson, p.card('api'), p.drafts], ['/work/api/.local/specs', '/work/api/.local/config.json', '/work/api/.local/repos.json', '/work/api/repos/api.md', '/work/api/.local/drafts'])
})

test('holds no key of the one-folder layout', () => {
  const removed = ['authored', 'explorations', 'exploration', 'repoDir', 'tours', 'refactors', 'repoPages', 'pages']
  assert.deepEqual(removed.filter((key) => key in pathsOf('/work/api/.brain')), [])
})

// A brain root holding the shared layout line `shared` in BRAIN.md and the local line `local` in .local/config.json; undefined writes none.
const layoutBrain = ({ shared, local, config = true } = {}) => {
  const root = `${folder()}/.brain`
  put(join(root, 'BRAIN.md'), `---\nkind: standalone\n${shared === undefined ? '' : `layout: ${shared}\n`}---\n\n# Brain\n`)
  if (config) put(join(root, '.local/config.json'), local === undefined ? '{ "parallelAgents": 2 }\n' : `{ "layout": ${local} }\n`)
  return root
}
const behind = (file, n) => `${file}: this brain's layout is ${n}, the plugin's is ${LAYOUT}: run /brain migrate`

test('layoutProblem is null when both lines equal LAYOUT', () => {
  assert.equal(LAYOUT, 1)
  assert.equal(layoutProblem(layoutBrain({ shared: LAYOUT, local: LAYOUT })), null)
})

test('layoutProblem names BRAIN.md when it has no layout line', () => {
  assert.equal(layoutProblem(layoutBrain({ local: LAYOUT })), behind('BRAIN.md', 'missing'))
})

test('layoutProblem names BRAIN.md when its layout is older', () => {
  assert.equal(layoutProblem(layoutBrain({ shared: 0, local: LAYOUT })), behind('BRAIN.md', 0))
})

test('layoutProblem names the local line when config.json is missing', () => {
  assert.equal(layoutProblem(layoutBrain({ shared: LAYOUT, config: false })), behind('.local/config.json', 'missing'))
})

test('layoutProblem names the local line when config.json has no layout', () => {
  assert.equal(layoutProblem(layoutBrain({ shared: LAYOUT })), behind('.local/config.json', 'missing'))
})

test('layoutProblem names the local line when its layout is older', () => {
  assert.equal(layoutProblem(layoutBrain({ shared: LAYOUT, local: 0 })), behind('.local/config.json', 0))
})

const newer = (file, n) => `${file}: this brain's layout is ${n}, newer than the plugin's ${LAYOUT}: update the plugin`

test('layoutProblem says to update the plugin when the shared line is newer', () => {
  assert.equal(layoutProblem(layoutBrain({ shared: LAYOUT + 1, local: LAYOUT })), newer('BRAIN.md', LAYOUT + 1))
})

test('layoutProblem says to update the plugin when the local line is newer', () => {
  assert.equal(layoutProblem(layoutBrain({ shared: LAYOUT, local: LAYOUT + 1 })), newer('.local/config.json', LAYOUT + 1))
})

test('layoutsOf gives each line of the brain, null for a line that is missing or no whole number', () => {
  assert.deepEqual(
    [
      layoutsOf(layoutBrain({ shared: 1, local: 0 })),
      layoutsOf(layoutBrain({})),
      layoutsOf(layoutBrain({ shared: 'x', config: false })),
    ],
    [{ shared: 1, local: 0 }, { shared: null, local: null }, { shared: null, local: null }],
  )
})
