// What the tests of the reference files share: read a file of this repository, cut a `## ` section from it, and find a numbered step.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const root = join(dirname(fileURLToPath(import.meta.url)), '..')

// A file of this repository by its path from the root, with `\n` line ends.
export const read = (path) => readFileSync(join(root, path), 'utf8').replace(/\r\n/g, '\n')

// The text of a `## ` section of a text; fails the test when the text has none of that name.
export const section = (text, heading) => {
  const lines = text.split('\n')
  const start = lines.indexOf(`## ${heading}`)
  assert.ok(start >= 0, `no section ${heading}`)
  const end = lines.findIndex((line, i) => i > start && line.startsWith('## '))
  return lines.slice(start + 1, end < 0 ? undefined : end).join('\n')
}

// The line of a text that starts the numbered step `<n>. **`.
export const step = (text, n) => text.split('\n').find((line) => line.startsWith(`${n}. **`))
