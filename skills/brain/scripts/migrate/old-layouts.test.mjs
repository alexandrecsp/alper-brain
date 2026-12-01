// Run: node --test skills/brain/scripts/migrate/old-layouts.test.mjs
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { oldLayoutOf } from './old-layouts.mjs'

const put = (path, text = '') => { mkdirSync(join(path, '..'), { recursive: true }); writeFileSync(path, text) }
const folder = () => mkdtempSync(join(tmpdir(), 'brain-layout-')).split('\\').join('/')

test('detects each old layout by its kind', () => {
  const standalone = folder()
  put(join(standalone, 'BRAIN.md'), '# Brain\n')
  put(join(standalone, 'notes/authored/api-retry.md'), 'A fact.\n')
  put(join(standalone, '.brain/drafts/api-retry.md'), 'A draft.\n')
  const embedded = folder()
  put(join(embedded, 'brain/BRAIN.md'), '# Brain\n')
  put(join(embedded, 'brain/notes/authored/api-retry.md'), 'A fact.\n')
  const local = folder()
  put(join(local, '.brain-local/BRAIN.md'), '# Brain\n')
  const legacy = folder()
  put(join(legacy, 'BRAIN.md'), '# Brain\n')
  put(join(legacy, 'repos/api/REPO.md'), 'The api repository.\n')
  const sdd = folder()
  put(join(sdd, 'BRAIN.md'), '# Brain\n')
  put(join(sdd, 'notes/authored/api-retry.md'), 'A fact.\n')
  put(join(sdd, '.sdd/specs/001-x/spec.md'), '# X\n')
  assert.deepEqual(
    [standalone, embedded, local, legacy, sdd].map(oldLayoutOf),
    ['standalone', 'embedded', 'local', 'legacy', 'sdd'],
  )
})

test("detects today's one-folder brain, by the host or by its .brain, from each of its markers", () => {
  const markers = ['notes/authored/api-retry.md', 'notes/exploration/api/x.md', 'repos/api/REPO.md', 'specs/001-x/spec.md', 'notes/drafts/upd.md', 'explore/api/a.md', 'locks/api.json', 'handoff/h.md', 'config.json', 'repos/repos.json']
  const brains = markers.map((marker) => {
    const f = folder()
    put(join(f, '.brain/BRAIN.md'), '---\nkind: standalone\n---\n')
    put(join(f, '.brain', marker), 'x\n')
    return f
  })
  assert.deepEqual(
    [...brains.map(oldLayoutOf), ...brains.map((f) => oldLayoutOf(`${f}/.brain`))],
    Array(markers.length * 2).fill('one-folder'),
  )
})

test('detects a clusters brain as none', () => {
  const f = folder()
  put(join(f, '.brain/BRAIN.md'), '---\nkind: standalone\n---\n')
  put(join(f, '.brain/notes/shared/api-retry.md'), 'A fact.\n')
  put(join(f, '.brain/repos/api.md'), 'The api repository.\n')
  put(join(f, '.brain/.local/specs/001-x/spec.md'), '# X\n')
  assert.deepEqual([oldLayoutOf(f), oldLayoutOf(`${f}/.brain`), oldLayoutOf(folder())], [null, null, null])
})
