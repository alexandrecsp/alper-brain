// The one place that knows the layouts before the clusters layout: finds which one a folder holds. A brain in the clusters layout,
// or no brain, is in none.
import { existsSync, readdirSync } from 'node:fs'
import { basename, join } from 'node:path'
import { brainRootOf } from '../../../../shared/brain-paths.mjs'

// The old layout a folder holds, if any, as its kind: `embedded` (a `brain/` folder holding BRAIN.md), `local` (a
// `.brain-local/` folder), or, for a folder holding BRAIN.md at its root, `sdd` (a `.sdd/` folder, the old name of
// the pipeline's `.brain/`), `legacy` (no `notes/`) or `standalone`. A `.brain/` holding the layout before the clusters, by the host or by
// the `.brain/` itself, is `one-folder`: it holds a team folder of that layout or a machine file in a place of it. Null for a clusters brain or no brain.
export function oldLayoutOf(folder) {
  const has = (...parts) => existsSync(join(folder, ...parts))
  const root = brainRootOf(folder)
  const inRoot = (...parts) => existsSync(join(root, ...parts))
  const cards = () => readdirSync(join(root, 'repos'), { withFileTypes: true }).some((e) => e.isDirectory() && inRoot('repos', e.name, 'REPO.md'))
  // The one-folder places: the team's folders of that layout, and the machine's files, which a pulled brain keeps there untracked.
  const oneFolderPlaces = () => [['notes', 'authored'], ['notes', 'exploration'], ['notes', 'drafts'], ['specs'], ['explore'], ['locks'], ['handoff'], ['config.json'], ['repos', 'repos.json']].some((p) => inRoot(...p))
  if (inRoot('BRAIN.md') && (oneFolderPlaces() || (inRoot('repos') && cards()))) return 'one-folder'
  if (inRoot('BRAIN.md') || basename(folder) === '.brain') return null
  if (has('brain', 'BRAIN.md')) return 'embedded'
  if (has('.brain-local', 'BRAIN.md')) return 'local'
  if (!has('BRAIN.md')) return null
  if (has('.sdd')) return 'sdd'
  return has('notes') ? 'standalone' : 'legacy'
}
