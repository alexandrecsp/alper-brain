// Run: node --test scripts/layout-rule.test.mjs
// The brain format reference's rule for the line a script prints on a brain whose layout is not the plugin's.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { read, section } from './reference-text.mjs'

test("The open session tells a skill to show a script's layout line and stop, for a brain behind and for one ahead", () => {
  assert.match(
    section(read('skills/brain/references/FORMAT.md'), 'The open session'),
    /When a script prints a line that starts `<file>: this brain's layout is`[^\n]*show it to the user and stop[^\n]*`run \/brain migrate`[^\n]*behind[^\n]*`update the plugin`[^\n]*ahead/,
  )
})
