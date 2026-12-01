// The last step of the layout move: writes the two layout lines of a brain, `layout: <n>` in BRAIN.md's frontmatter and
// `"layout": <n>` in `.local/config.json`. It leaves every other line of both files as it is.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { findBrain, layoutsOf, pathsOf } from '../../../../shared/brain-paths.mjs'
import { setFrontLine } from './front-line.mjs'

// The config's text with its `layout` key set to `to`, its other keys kept; a missing file starts from `{}`.
function configWithLayout(path, to) {
  let config = {}
  try {
    config = JSON.parse(readFileSync(path, 'utf8'))
  } catch (e) {
    if (e.code !== 'ENOENT') throw new Error(`${path} is no JSON: fix it, then run the migration again`)
  }
  return `${JSON.stringify({ ...config, layout: to }, null, 2)}
`
}

// Writes each line that is not `to` yet, and none other: `to` is the number the step ends at, which migrate.mjs passes.
export function writeLayoutLines(folder, { dry = false, to } = {}) {
  const root = findBrain(folder)
  const at = pathsOf(root)
  const { shared, local } = layoutsOf(root)
  if (shared !== to) {
    console.log(`write ${at.brainMd}: layout: ${to}`)
    if (!dry) writeFileSync(at.brainMd, setFrontLine(readFileSync(at.brainMd, 'utf8'), 'layout', to))
  }
  if (local !== to) {
    console.log(`write ${at.config}: "layout": ${to}`)
    if (!dry) {
      mkdirSync(dirname(at.config), { recursive: true })
      writeFileSync(at.config, configWithLayout(at.config, to))
    }
  }
}
