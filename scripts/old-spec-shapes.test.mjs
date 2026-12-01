// Run: node --test scripts/old-spec-shapes.test.mjs
// The references that once moved an old spec shape: build's step 1, MIGRATE.md and open-pr hold no step or pointer for one.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { read } from './reference-text.mjs'

test("build's step 1 holds no bullet on rename, layout or migrate", () => {
  const build = read('skills/build/SKILL.md')
  const start = build.indexOf('\n1. **Start the call.**')
  const step1 = build.slice(start, build.indexOf('\n2. ', start))
  assert.ok(start > 0 && step1.length > 0)
  assert.deepEqual(step1.match(/`(?:rename|layout|migrate)`/g), null)
})

test('MIGRATE.md holds no Tracks or Builds after section', () => {
  const headings = read('skills/brain/references/MIGRATE.md').split('\n').filter((l) => l.startsWith('## '))
  assert.deepEqual(headings.filter((h) => /^## (Tracks|Builds after)$/.test(h)), [])
})

test("open-pr points at no flat layout of FORMAT.md, which FORMAT.md no longer defines", () => {
  assert.deepEqual(read('skills/open-pr/SKILL.md').split('\n').filter((l) => /flat layout/.test(l)), [])
})
