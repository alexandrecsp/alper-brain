// Run: node --test scripts/eval-fixture-brain.test.mjs
// Tests the eval fixture evals/_fixtures/brain.sh, which sits outside the folders check.mjs scans for tests.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const fixture = join(dirname(fileURLToPath(import.meta.url)), '..', 'evals', '_fixtures', 'brain.sh').replaceAll('\\', '/')

test('the eval brain holds both layout lines', () => {
  const work = mkdtempSync(join(tmpdir(), 'eval-brain-'))
  const home = mkdtempSync(join(tmpdir(), 'eval-home-'))
  const r = spawnSync('bash', ['-c', `PHASE=squash REVIEW=none . "${fixture}"`], {
    cwd: work,
    encoding: 'utf8',
    env: { ...process.env, HOME: home, GIT_CONFIG_GLOBAL: join(home, '.gitconfig') },
  })
  assert.equal(r.status, 0, r.stderr)
  assert.match(readFileSync(join(work, '.brain/BRAIN.md'), 'utf8'), /^---\n(?:.*\n)*?layout: 1\n(?:.*\n)*?---\n/)
  assert.equal(JSON.parse(readFileSync(join(work, '.brain/.local/config.json'), 'utf8')).layout, 1)
})
