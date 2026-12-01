// The layout a folder's brain is in: 0 for a brain of an older kind, else the lowest of its two layout lines, 0 for a line that is missing. Throws an Error whose
// message says what stopped it, for a folder with no brain and for a brain in a layout newer than the plugin's.
import { LAYOUT, findBrain, layoutsOf } from '../../../../shared/brain-paths.mjs'
import { oldLayoutOf } from './old-layouts.mjs'

export function layoutOf(folder) {
  if (oldLayoutOf(folder)) return 0
  const root = findBrain(folder)
  if (!root) throw new Error(`${folder} holds no brain`)
  const { shared, local } = layoutsOf(root)
  const layout = Math.min(shared ?? 0, local ?? 0)
  const newest = Math.max(shared ?? 0, local ?? 0)
  if (newest > LAYOUT) throw new Error(`this brain's layout is ${newest}, newer than the plugin's ${LAYOUT}: update the plugin`)
  return layout
}
