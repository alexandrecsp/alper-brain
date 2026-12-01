#!/usr/bin/env node
// Moves the brain in a folder to the layout this plugin reads, whatever its layout: finds the brain's layout, then runs each step
// of the registry from it to LAYOUT, in order. A brain with no layout line has layout 0. `--dry-run` prints each step's plan and
// writes nothing. It does not commit. A run with nothing to move says so, so a run that stopped resumes by running it again.
//   node migrate.mjs <folder> [--dry-run]
import { existsSync } from 'node:fs'
import { fwd } from '../../../../shared/brain-paths.mjs'
import { layoutOf } from './layout-of.mjs'
import { STEPS } from './steps.mjs'

const args = process.argv.slice(2)
const dry = args.includes('--dry-run')
const folder = fwd(args.find((a) => !a.startsWith('--')) ?? '')
const fail = (message) => { console.error(message); process.exit(1) }
if (!folder || !existsSync(folder)) fail('usage: node migrate.mjs <folder> [--dry-run]')

let layout
try { layout = layoutOf(folder) } catch (e) { fail(e.message) }
let ran = 0
for (const step of STEPS) {
  if (step.from !== layout) continue
  const title = `Step: ${step.name} (${step.scope.join(' and ')})`
  // A dry run moves nothing, so a step after one that has work cannot see its folder as that step leaves it: it is named only.
  if (dry && ran) { console.log(`${title}: follows once the step above has run`); continue }
  if (!step.detect(folder)) continue
  console.log(title)
  try { step.run(folder, { dry, to: step.to }) } catch (e) { fail(e.message) }
  layout = step.to
  ran++
}
if (!ran) console.log('Nothing to move')
