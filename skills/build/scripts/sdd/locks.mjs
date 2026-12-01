// Build's **Locks**: the claims a spec's build holds on each repository it still changes.
import { existsSync, readdirSync, rmSync } from 'node:fs'
import { basename, join } from 'node:path'
import { brainOf, pathsFor, read, readTracks, tryWrite } from './spec-folder.mjs'

const lockFile = (brain, slug) => join(pathsFor(brain).locks, `${slug}.json`)
const readLock = (brain, slug) => {
  try { return JSON.parse(read(lockFile(brain, slug))) } catch { return null }
}

/**
 * Build's claim on the repositories it changes, by its **Locks**: each repository of a track with a milestone not
 * landed. A claim another spec holds stops the claim, unless `take`. Returns { locked, held, unwritten }: the slugs
 * claimed, the claims of other specs as { slug, spec, since }, and the slugs a read-only sandbox kept it from writing.
 */
export const lock = (specDir, { take = false } = {}) => {
  const brain = brainOf(specDir)
  const spec = basename(specDir)
  const slugs = readTracks(specDir).tracks.filter((t) => t.milestones.some((m) => !m.landed)).map((t) => t.slug)
  const held = slugs.map((slug) => ({ slug, ...readLock(brain, slug) })).filter((l) => l.spec && l.spec !== spec)
  if (held.length && !take) return { locked: [], held, unwritten: [] }
  const since = new Date().toISOString()
  const unwritten = slugs.filter((slug) => {
    const mine = readLock(brain, slug)?.spec === spec
    return !tryWrite(lockFile(brain, slug), `${JSON.stringify({ spec, since: mine ? readLock(brain, slug).since : since })}\n`)
  })
  return { locked: slugs.filter((s) => !unwritten.includes(s)), held: [], unwritten }
}

/** Releases the claims this spec holds; returns their slugs. */
export const unlock = (specDir) => {
  const brain = brainOf(specDir)
  const spec = basename(specDir)
  const dir = pathsFor(brain).locks
  const mine = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).filter((slug) => readLock(brain, slug)?.spec === spec) : []
  return mine.filter((slug) => {
    try { rmSync(lockFile(brain, slug), { force: true }); return true } catch { return false }
  })
}
