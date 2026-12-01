#!/usr/bin/env node
// Runs every check that needs no model and no API key: the section references, the phases, the scripts' tests and
// the Agent Watcher pane's tests. Exits 1 when any fails. `.github/workflows/checks.yml` runs it on every push.
//   node scripts/check.mjs
import { spawnSync } from 'node:child_process'
import { readdirSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

const tests = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? tests(join(dir, e.name)) : e.name.endsWith('.test.mjs') ? [relative(root, join(dir, e.name))] : [],
  )

const checks = [
  ['section references', 'node', ['scripts/check-refs.mjs']],
  ['phases', 'node', ['scripts/check-phases.mjs']],
  ['script tests', 'node', ['--test', ...['shared', 'skills', 'server', 'scripts'].flatMap((d) => tests(join(root, d)))]],
  ['Agent Watcher pane tests', 'claude', ['plugin', 'test', '.']],
]

// What a failing check prints: for `node --test`, its `failing tests:` summary, where each failing test's
// `test at <file>:<line>` and name sit above its error, so a long stack never cuts the name; for any other output,
// its last 30 lines.
const failures = (out) => {
  const lines = out.trim().split('\n')
  const at = lines.findIndex((l) => /^\S*\s*failing tests:/.test(l))
  return (at === -1 ? lines.slice(-30) : lines.slice(at, at + 200)).join('\n')
}

let failed = 0
for (const [name, cmd, args] of checks) {
  const r = spawnSync(cmd, args, { cwd: root, encoding: 'utf8', shell: process.platform === 'win32' })
  if (r.error?.code === 'ENOENT' || (cmd === 'claude' && /not recognized|not found/.test(r.stderr ?? ''))) {
    console.log(`skip  ${name}: ${cmd} is not installed`)
    continue
  }
  const ok = r.status === 0
  console.log(`${ok ? 'ok  ' : 'FAIL'}  ${name}`)
  if (!ok) {
    failed++
    console.log(failures(`${r.stdout ?? ''}${r.stderr ?? ''}`))
  }
}
process.exit(failed ? 1 : 0)
