// The registry of the layout move: one step for each change of layout, in the order they run. A step holds the layout it starts
// from and ends at, the state it moves (`shared`: what git carries to the team, `local`: this machine's `.local/`), `detect(folder)`
// for whether it has work in a folder, and `run(folder, { dry, to })`, which prints its plan and, unless `dry`, does it; `to` is the layout the step ends at. Adding a layout
// change adds the step that takes the brain from the old layout to the new one, and touches none of the others.
import { findBrain, layoutsOf } from '../../../../shared/brain-paths.mjs'
import { moveIntoBrainFolder } from './into-brain-folder.mjs'
import { moveToClusters } from './move-to-clusters.mjs'
import { oldLayoutOf } from './old-layouts.mjs'
import { writeLayoutLines } from './write-layout-lines.mjs'

// The kinds of older brain that take the first move.
const OLDER_KINDS = ['standalone', 'embedded', 'local', 'legacy', 'sdd']

export const STEPS = [
  {
    name: 'Move into .brain/',
    from: 0,
    to: 0,
    scope: ['shared'],
    detect: (folder) => OLDER_KINDS.includes(oldLayoutOf(folder)),
    run: moveIntoBrainFolder,
  },
  {
    name: 'Move into the clusters layout',
    from: 0,
    to: 0,
    scope: ['shared', 'local'],
    detect: (folder) => oldLayoutOf(folder) === 'one-folder',
    run: moveToClusters,
  },
  {
    name: 'Write the layout lines',
    from: 0,
    to: 1,
    scope: ['shared', 'local'],
    detect: (folder) => {
      const root = findBrain(folder)
      if (!root) return false
      const { shared, local } = layoutsOf(root)
      return shared !== 1 || local !== 1
    },
    run: writeLayoutLines,
  },
]
