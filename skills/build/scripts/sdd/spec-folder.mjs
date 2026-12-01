// Reads a spec folder, and writes a file a sandbox may refuse: its brain, its tracks and milestones, its lines, the cap and the brain's repos.json.
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { brainOfSpec, findBrain, fwd, oldLayoutOf, pathsOf } from '../../../../shared/brain-paths.mjs'
import { atEntries, commitOf, field, heading, ids, isNone, orNull, toFix, unanswered } from './markdown-lines.mjs'

export const DEFAULT_CAP = 5
export const slash = (p) => p.replace(/\\/g, '/')

export const read = (p) => readFileSync(p, 'utf8')
const dirs = (p) => (existsSync(p) ? readdirSync(p).filter((n) => !n.startsWith('.') && statSync(join(p, n)).isDirectory()).sort() : [])
const numbered = (n) => /^\d{3}/.test(n)

/** The brain root a folder names: the `.brain/` it holds or is, else the folder itself. */
export const rootOf = (folder) => resolve(findBrain(folder) ?? folder)
// The clusters layout is the one sdd.mjs reads. A brain still in the one-folder layout, as the one a build is moving
// off it, keeps working by its own paths until its move: oneFolder, brainOf, oneFolderPaths and readTracks hold that, and go
// with it. docs/STRUCTURE.md records this as the one exception to brain-paths.mjs being the one home of the brain's paths.
export const oneFolder = (brain) => oldLayoutOf(rootOf(brain)) === 'one-folder'
/** The brain root above a spec folder: three levels up from `.local/specs/<spec>`, two from a one-folder brain's `specs/<spec>`. */
export const brainOf = (specDir) =>
  resolve(basename(dirname(dirname(specDir))) === '.local' ? brainOfSpec(specDir) : dirname(dirname(specDir)))
/** The paths sdd.mjs reads in a one-folder brain, under the keys of pathsOf: brain-paths.mjs holds the clusters paths only. */
const oneFolderPaths = (root) => {
  const at = (...parts) => fwd(join(root, ...parts))
  return { notes: at('notes'), specs: at('specs'), config: at('config.json'), reposJson: at('repos', 'repos.json'), locks: at('locks'), card: (slug) => at('repos', slug, 'REPO.md') }
}
/** Every path of a brain, by brain-paths.mjs: the folder given is the brain's root or the folder holding it. */
export const pathsFor = (brain) => (oneFolder(brain) ? oneFolderPaths(rootOf(brain)) : pathsOf(rootOf(brain)))

/** The spec folder a spec id names under the brain's `.local/specs/` (a one-folder brain's `specs/`), by SPEC-ID.md. */
export const resolveSpec = (arg, brain) => {
  const asPath = resolve(arg)
  if (existsSync(join(asPath, 'spec.md'))) return asPath
  const m = /^s?(\d+)/i.exec(basename(arg.replace(/[\\/]+$/, '')))
  if (!m) throw new Error(`Not a spec id or spec folder: ${arg}`)
  const nnn = m[1].padStart(3, '0')
  const root = pathsFor(brain).specs
  const found = dirs(root).filter((n) => n.startsWith(nnn))
  if (found.length !== 1) throw new Error(`${found.length ? 'Several spec folders' : 'No spec folder'} for ${arg} under ${root}${found.length ? `: ${found.join(', ')}` : ''}`)
  return join(root, found[0])
}

export const readMilestone = (dir, track) => {
  const md = read(join(dir, 'milestone.md'))
  const reviewPath = join(dir, 'review.md')
  const review = existsSync(reviewPath) ? read(reviewPath) : null
  const tickets = readdirSync(dir)
    .filter((n) => /^\d{3}-.*\.md$/.test(n))
    .sort()
    .map((file) => {
      const t = read(join(dir, file))
      return {
        n: file.slice(0, 3),
        file,
        title: heading(t).replace(/^Ticket\s+\d+:\s*/, ''),
        status: field(t, 'Status') ?? 'todo',
        dependsOn: ids(field(t, 'Depends on')),
        commit: commitOf(t),
      }
    })
  return {
    n: basename(dir).slice(0, 3),
    folder: basename(dir),
    dir,
    track: track ?? orNull(field(md, 'Repo')),
    title: heading(md).replace(/^Milestone\s+\d+:\s*/, ''),
    phase: field(md, 'Phase') ?? 'none',
    squash: orNull(field(md, 'Squash')),
    landed: orNull(field(md, 'Landed')),
    buildsAfter: ids(field(md, 'Builds after')),
    landsAfter: ids(field(md, 'Lands after')),
    tickets,
    review: review === null ? null : { head: orNull(field(review, 'Head')), unanswered: unanswered(review), toFix: toFix(review) },
  }
}

/**
 * Every milestone of a spec folder, in tracks: [{ slug, milestones }], with the layout it was read in. The folders
 * straight in the spec folder are its milestones when they start with three digits (flat), else its tracks; a
 * one-folder brain's spec holds them under `milestones/`.
 */
export const readTracks = (specDir) => {
  const root = existsSync(join(specDir, 'milestones')) ? join(specDir, 'milestones') : specDir
  const flat = dirs(root).filter(numbered)
  if (flat.length) {
    const ms = flat.map((n) => readMilestone(join(root, n), null))
    const slugs = [...new Set(ms.map((m) => m.track ?? '?'))]
    return { layout: 'flat', tracks: slugs.map((slug) => ({ slug, milestones: ms.filter((m) => (m.track ?? '?') === slug) })) }
  }
  const tracks = dirs(root).filter((n) => !numbered(n)).map((slug) => ({
    slug,
    milestones: dirs(join(root, slug)).filter(numbered).map((n) => readMilestone(join(root, slug, n), slug)),
  }))
  return { layout: 'tracks', tracks }
}

export const readSpecLines = (specDir) => {
  const md = read(join(specDir, 'spec.md'))
  const repos = (field(md, 'Repos') ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  const landings = field(md, 'Landings')
  return {
    title: heading(md),
    repos,
    key: field(md, 'Key'),
    base: atEntries(field(md, 'Base')),
    dependsOn: isNone(field(md, 'Depends on')) ? [] : field(md, 'Depends on').split(',').map((s) => s.trim()).filter(Boolean),
    brainNotes: field(md, 'Brain notes'),
    landings: landings ? landings.split(';').map((s) => s.trim()).filter(Boolean) : [],
    landed: field(md, 'Landed') === null ? null : atEntries(field(md, 'Landed')),
    merged: field(md, 'Merged') === null ? null : atEntries(field(md, 'Merged')),
    abandoned: field(md, 'Abandoned'),
  }
}

/** The `parallelAgents` setting by FORMAT.md's **Settings**: { cap, problem }. */
export const readCap = (brain) => {
  const path = pathsFor(brain).config
  if (!existsSync(path)) return { cap: DEFAULT_CAP }
  let cfg
  try { cfg = JSON.parse(read(path)) } catch { return { cap: DEFAULT_CAP, problem: `${path} does not parse as JSON` } }
  if (cfg === null || typeof cfg !== 'object' || Array.isArray(cfg)) return { cap: DEFAULT_CAP, problem: `${path} is not a JSON object` }
  const v = cfg.parallelAgents
  if (v === undefined) return { cap: DEFAULT_CAP }
  return Number.isInteger(v) && v > 0 ? { cap: v } : { cap: DEFAULT_CAP, problem: `parallelAgents ${JSON.stringify(v)} is not a positive whole number` }
}

// The clones the brain registers, by slug: its .local/repos.json.
export const readRepos = (brain) => {
  const path = pathsFor(brain).reposJson
  if (!existsSync(path)) return {}
  try { return JSON.parse(read(path)) } catch { return {} }
}

// --- a repository card, and writing a file ----------------------------------------------------------------

/** A field of a repository's card frontmatter, or null. */
export const cardField = (brain, slug, key) => {
  const card = pathsFor(brain).card(slug)
  const fm = existsSync(card) ? (/^---\r?\n([\s\S]*?)\r?\n---/.exec(read(card))?.[1] ?? '') : ''
  return new RegExp(`^${key}:\\s*(.*)$`, 'm').exec(fm)?.[1].trim() ?? null
}

/** Whether a repository has no remote: its card's `remote` is `local only`, or it has no card. */
export const localOnly = (brain, slug) => {
  const r = cardField(brain, slug, 'remote')
  return !r || isNone(r) || /^local only$/i.test(r)
}

/** Writes a file, or returns false when a read-only sandbox refuses the write. */
export const tryWrite = (file, text) => {
  try {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, text)
    return true
  } catch (e) {
    // A read-only sandbox refuses a mkdir with ENOENT, even under a folder that exists.
    if (['EROFS', 'EACCES', 'EPERM', 'ENOENT'].includes(e.code)) return false
    throw e
  }
}
