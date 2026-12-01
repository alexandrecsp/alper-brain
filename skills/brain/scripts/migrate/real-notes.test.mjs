// Run: node --test skills/brain/scripts/migrate/real-notes.test.mjs
// The migrate seam on brains that look like real ones: each old layout holds an authored note on one repository, a shared note, an
// explored note, a card and a draft, all with frontmatter. The same test of the move runs on each, and on a pulled brain.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const script = join(dirname(fileURLToPath(import.meta.url)), 'migrate.mjs')
const checks = join(dirname(fileURLToPath(import.meta.url)), '..', 'check-notes.mjs')
const put = (path, text) => { mkdirSync(join(path, '..'), { recursive: true }); writeFileSync(path, text) }
const git = (dir, ...a) => {
  const r = spawnSync('git', ['-C', dir, '-c', 'core.autocrlf=false', '-c', 'user.name=Ana', '-c', 'user.email=ana@t', ...a], { encoding: 'utf8' })
  assert.equal(r.status, 0, r.stderr)
  return r.stdout.trim()
}
const commit = (dir, title) => { git(dir, 'add', '-A'); git(dir, 'commit', '-q', '-m', title) }
const migrate = (folder) => {
  const r = spawnSync(process.execPath, [script, folder], { encoding: 'utf8' })
  return { status: r.status, out: r.stdout, err: r.stderr }
}

// The notes a fixture holds, each with frontmatter that the note checks accept, so one run of them prints `schema: ok`. A note of the
// oldest layout (`legacy`) has no `repos` line on the note its folder `repos/api/` gave a repository.
const CARD = '---\nslug: api\nremote: local only\n---\n\nThe api repository.\n'
const WEB_CARD = '---\nslug: web\nremote: local only\n---\n\nThe web repository.\n'
const retry = (repos) => `---\nname: retry\ndescription: The api retries a failed call twice\ntype: concept\n${repos}---\n\nThe api retries a failed call twice.\n`
const overview = (repos) => `---\nname: overview\ndescription: Api and web agree on the call shape\ntype: decision\nlayer: business\n${repos}---\n\nBoth sides use one call shape.\n`
const ROUTER = '---\nname: router\ndescription: How the api routes a call\ntype: concept\nexplored: 3f9a1c2\n---\n\nThe router picks a handler by path.\n'
// A draft that updates the retry note: its `target` is where that note sits in the layout the brain is in.
const draft = (target) => `---\nname: retry\ndescription: The api retries three times now\ntype: concept\naction: update\ntarget: ${target}\nrepos: [api]\n---\n\nThe api retries three times now.\n`
const DRAFT = 'upd-retry.md'

// The team's files of an old brain, under `at`, in the layout `kind` names.
function oldTeam(at, kind) {
  const one = kind === 'one-folder'
  put(join(at, 'BRAIN.md'), one ? '---\nkind: standalone\n---\n\n# Second brain\n' : '# Second brain\n\nOur notes.\n')
  if (kind === 'legacy') {
    put(join(at, 'shared/overview.md'), overview('repos: [api, web]\n'))
    put(join(at, 'repos/api/retry.md'), retry(''))
    put(join(at, 'repos/api/explored/router.md'), ROUTER)
    put(join(at, 'repos/api/REPO.md'), CARD)
    put(join(at, 'repos/web/REPO.md'), WEB_CARD)
    return
  }
  put(join(at, 'notes/authored/retry.md'), retry('repos: [api]\n'))
  put(join(at, 'notes/authored/overview.md'), overview('repos: [api, web]\n'))
  put(join(at, one ? 'notes/exploration/api/router.md' : 'notes/repos/api/explored/router.md'), ROUTER)
  put(join(at, one ? 'repos/api/REPO.md' : 'notes/repos/api/REPO.md'), CARD)
  put(join(at, one ? 'repos/web/REPO.md' : 'notes/repos/web/REPO.md'), WEB_CARD)
}

// A temporary host holding a brain of an old layout (or a pulled one) with real notes; returns the host folder.
function realBrain(kind) {
  const folder = mkdtempSync(join(tmpdir(), `brain-real-${kind}-`))
  git(folder, 'init', '-q')
  put(join(folder, 'CLAUDE.md'), 'agent\n')
  if (kind === 'one-folder') {
    const root = join(folder, '.brain')
    oldTeam(root, kind)
    put(join(root, '.gitignore'), 'config.json\nnotes/drafts/\nrepos/repos.json\nrepos/*/snapshots/\nspecs/\nexplore/\nlocks/\nhandoff/\n')
    put(join(root, 'notes/drafts', DRAFT), draft('notes/authored/retry.md'))
    put(join(root, 'config.json'), '{}\n')
    return { folder }
  }
  if (kind === 'pulled' || kind === 'pulled-lean') {
    // What a pull leaves: the shared files and BRAIN.md's `layout: 1` are current, and the committed `.gitignore` ignores `.local/`,
    // but this machine's own files still sit in the one-folder places, untracked.
    const root = join(folder, '.brain')
    put(join(root, 'BRAIN.md'), '---\nkind: standalone\nlayout: 1\n---\n\n# Second brain\n')
    put(join(root, '.gitignore'), '.local/\n')
    put(join(root, 'notes/repos/api/retry.md'), retry('repos: [api]\n'))
    put(join(root, 'notes/shared/overview.md'), overview('repos: [api, web]\n'))
    put(join(root, 'notes/repos/api/router.md'), ROUTER)
    put(join(root, 'repos/api.md'), CARD)
    put(join(root, 'repos/web.md'), WEB_CARD)
    commit(folder, 'Pulls the second brain')
    put(join(root, 'config.json'), '{ "mode": "keep" }\n')
    put(join(root, 'repos/repos.json'), '{ "api": "C:/work/api" }\n')
    put(join(root, 'notes/drafts', DRAFT), draft('notes/repos/api/retry.md'))
    // The lean one holds no folder that marks the one-folder layout: only the three files every machine has.
    if (kind === 'pulled') {
      put(join(root, 'specs/001-x/spec.md'), 'spec\n')
      put(join(root, 'explore/api/area/a.md'), 'scratch\n')
      put(join(root, 'locks/api.json'), '{}\n')
      put(join(root, 'handoff/h.md'), 'handoff\n')
    }
    return { folder }
  }
  // The older kinds keep the team's files in a folder of their own (`embedded`, `local`) or the host's root, and the pipeline's
  // work in `.brain/` (`.sdd/` for sdd) beside them.
  const team = { embedded: join(folder, 'brain'), local: join(folder, '.brain-local') }[kind] ?? folder
  const pipe = join(team, kind === 'sdd' ? '.sdd' : '.brain')
  if (kind === 'local') {
    writeFileSync(join(folder, '.git/info/exclude'), '# local\n.brain-local/\n')
    mkdirSync(team)
    git(team, 'init', '-q')
  }
  oldTeam(team, kind)
  put(join(team, '.gitignore'), `${kind === 'sdd' ? '.sdd' : '.brain'}/\n`)
  put(join(pipe, 'drafts', DRAFT), draft(kind === 'legacy' ? 'repos/api/retry.md' : 'notes/authored/retry.md'))
  put(join(pipe, 'links.json'), '{ "api": "C:/work/api" }\n')
  put(join(pipe, 'config.json'), '{}\n')
  if (kind === 'local') commit(team, 'Creates the second brain')
  commit(folder, 'Creates the host')
  return { folder }
}

// Every file under a folder, as sorted relative paths with forward slashes, with no `.git`.
const files = (dir, rel = '') => readdirSync(join(dir, rel), { withFileTypes: true }).flatMap((e) =>
  e.name === '.git' ? [] : e.isDirectory() ? files(dir, `${rel}${e.name}/`) : [`${rel}${e.name}`]).sort()

// Every file of the pulled brain after one run: the shared ones where they were, the machine's moved under `.local/`.
const PULLED = [
  'CLAUDE.md', '.brain/.gitignore', '.brain/BRAIN.md', '.brain/notes/repos/api/retry.md', '.brain/notes/repos/api/router.md',
  '.brain/notes/shared/overview.md', '.brain/repos/api.md', '.brain/repos/web.md',
  '.brain/.local/config.json', '.brain/.local/drafts/upd-retry.md', '.brain/.local/explore/api/area/a.md', '.brain/.local/handoff/h.md',
  '.brain/.local/locks/api.json', '.brain/.local/repos.json', '.brain/.local/specs/001-x/spec.md',
].sort()

// The same, for the pulled brain that holds only config.json, repos.json and a draft.
const PULLED_LEAN = PULLED.filter((f) => !/specs|explore|handoff|locks/.test(f))

const OLD_LAYOUTS = ['standalone', 'embedded', 'local', 'sdd', 'legacy', 'one-folder']
const FIXTURES = [...OLD_LAYOUTS, 'pulled', 'pulled-lean']

test.describe('a brain with real notes', () => {
  for (const kind of FIXTURES) {
    test(`a ${kind} brain's note on one repository ends in its repository's notes folder with its repos line`, () => {
      const { folder } = realBrain(kind)
      const r = migrate(folder)
      assert.equal(r.status, 0, r.err)
      assert.match(readFileSync(join(folder, '.brain/notes/repos/api/retry.md'), 'utf8'), /^repos: \[api\]$/m)
    })
  }

  for (const kind of FIXTURES) {
    test(`a ${kind} brain's update draft targets the new path of its note`, () => {
      const { folder } = realBrain(kind)
      const r = migrate(folder)
      assert.equal(r.status, 0, r.err)
      assert.match(readFileSync(join(folder, '.brain/.local/drafts', DRAFT), 'utf8'), /^target: notes\/repos\/api\/retry\.md$/m)
    })
  }

  for (const kind of FIXTURES) {
    test(`a ${kind} brain's note checks print schema: ok after one run`, () => {
      const { folder } = realBrain(kind)
      assert.equal(migrate(folder).status, 0)
      const r = spawnSync(process.execPath, [checks, join(folder, '.brain')], { encoding: 'utf8' })
      const lines = `${r.stdout}${r.stderr}`.split('\n').filter(Boolean)
      assert.deepEqual([r.status, lines.at(-1).startsWith('schema: ok')], [0, true], lines.join('\n'))
    })
  }

  test("a pulled brain's machine files move into .local/ and its local line is written", () => {
    const { folder } = realBrain('pulled')
    const r = migrate(folder)
    assert.deepEqual(
      [r.status, files(folder), JSON.parse(readFileSync(join(folder, '.brain/.local/config.json'), 'utf8')), git(folder, 'status', '--porcelain', '--', '.brain/BRAIN.md')],
      [0, PULLED, { mode: 'keep', layout: 1 }, ''],
      r.err,
    )
  })

  test("a pulled brain with only config.json, repos.json and a draft has them moved into .local/, none left for the team", () => {
    const { folder } = realBrain('pulled-lean')
    const r = migrate(folder)
    assert.deepEqual(
      [r.status, files(folder), JSON.parse(readFileSync(join(folder, '.brain/.local/config.json'), 'utf8')), git(folder, 'status', '--porcelain', '--', '.brain/BRAIN.md')],
      [0, PULLED_LEAN, { mode: 'keep', layout: 1 }, ''],
      r.err,
    )
  })

  for (const kind of FIXTURES) {
    test(`a second run on a ${kind} brain prints Nothing to move`, () => {
      const { folder } = realBrain(kind)
      assert.equal(migrate(folder).status, 0)
      const r = migrate(folder)
      assert.deepEqual([r.status, r.out], [0, 'Nothing to move\n'], r.err)
    })
  }
})
