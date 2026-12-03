// The brain's layout number, and the one check every script that opens a brain runs first. This folder, migrate/,
// is the only code that knows an older layout: every other script reads layout LAYOUT alone and stops on a brain
// whose layout is not LAYOUT, with the line layoutProblem gives. The brain's FORMAT.md **Layout** defines the line.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

/** The layout this plugin reads. A change to the layout raises it, and adds a step to migrate.mjs in the same change. */
export const LAYOUT = 1

/** The number on BRAIN.md's `layout` frontmatter line, or 0 when it has none. */
export const sharedLayoutOf = (brain) => {
  const text = existsSync(join(brain, 'BRAIN.md')) ? readFileSync(join(brain, 'BRAIN.md'), 'utf8') : ''
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? ''
  const n = /^layout:\s*(\d+)\s*$/m.exec(fm)?.[1]
  return n === undefined ? 0 : Number(n)
}

/** Whether a path names a note, card or draft target in layout 0: under repos/ or shared/ at the brain's root. */
export const isOldPath = (path) => /^(repos|shared)\//.test(path)

/**
 * This machine's part of the brain, which git never shares, is behind when it still holds what layout 0 left: the
 * local folder under its old name `.sdd/`, or a draft whose target names a layout-0 path.
 */
const localBehind = (brain) => {
  if (existsSync(join(brain, '.sdd'))) return true
  const drafts = join(brain, '.brain', 'drafts')
  if (!existsSync(drafts)) return false
  return readdirSync(drafts).filter((f) => f.endsWith('.md')).some((f) => {
    const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(join(drafts, f), 'utf8'))?.[1] ?? ''
    return isOldPath(/^target:\s*(.*)$/m.exec(fm)?.[1].trim() ?? '')
  })
}

/** The brain's layout: the shared line, or 0 while this machine's part is behind. */
export const layoutOf = (brain) => (localBehind(brain) ? 0 : sharedLayoutOf(brain))

/** null when the brain is at LAYOUT, else the one line a script prints before it stops. */
export const layoutProblem = (brain) => {
  const n = layoutOf(brain)
  if (n === LAYOUT) return null
  const where = brain.replace(/\\/g, '/')
  return `${where}: this brain's layout is ${n}, the plugin's is ${LAYOUT}: ${n < LAYOUT ? 'run /brain-migrate' : 'update the plugin'}`
}

/**
 * Where a path sat in any layout the brain's git history holds: an authored note, an explored note or a card, with
 * the repository its folder names. Only the timeline reads the past, so only it calls this; a reader of the brain as
 * it is now calls notes.mjs's placeOf.
 */
export const pastPlaceOf = (path) => {
  const p = path.split('/')
  if (p[0] === 'notes') {
    if (p[1] === 'authored' && p.length === 3) return { kind: 'authored', slug: null, layout: LAYOUT }
    if (p[1] === 'repos' && p.length === 4 && p[3] === 'REPO.md') return { kind: 'card', slug: p[2], layout: LAYOUT }
    if (p[1] === 'repos' && p.length === 5 && p[3] === 'explored') return { kind: 'explored', slug: p[2], layout: LAYOUT }
    return null
  }
  if (p[0] === 'shared' && p.length === 2) return { kind: 'authored', slug: null, layout: 0 }
  if (p[0] === 'repos' && p.length === 3) return { kind: p[2] === 'REPO.md' ? 'card' : 'authored', slug: p[1], layout: 0 }
  if (p[0] === 'repos' && p.length === 4 && p[2] === 'explored') return { kind: 'explored', slug: p[1], layout: 0 }
  return null
}
