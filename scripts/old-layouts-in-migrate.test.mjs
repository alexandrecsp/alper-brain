// Run: node --test scripts/old-layouts-in-migrate.test.mjs
// The migrate module is the one place that knows an old layout of a brain (docs/STRUCTURE.md): no other source file detects one.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { relativeTo } from '../shared/brain-paths.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const SKIPPED = new Set(['node_modules', '.git', '.brain'])
const sources = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  if (SKIPPED.has(e.name)) return []
  const path = join(dir, e.name)
  return e.isDirectory() ? sources(path) : /\.(mjs|ts|tsx|html)$/.test(e.name) && !e.name.endsWith('.test.mjs') ? [relativeTo(root, path)] : []
})

// What names an old layout: its detection, its folders, its paths. `(?<![a-z-])` keeps `milestone-folder` out.
const OLD_LAYOUT = /oldLayoutOf|\.brain-local|(?<![a-z-])one-folder|['"]\.sdd['"]|notes\/authored|notes\/exploration/
// The one reader of old paths outside the migrate module: the note history reads them in past commits.
const READS_THE_PAST = 'server/application/services/brain-history.service.mjs'

test('no module outside the migrate module detects an old layout', () => {
  const naming = sources(root)
    .filter((f) => !f.startsWith('skills/brain/scripts/migrate/') && f !== READS_THE_PAST)
    .filter((f) => OLD_LAYOUT.test(readFileSync(join(root, f), 'utf8')))
  assert.deepEqual(naming, [])
})
