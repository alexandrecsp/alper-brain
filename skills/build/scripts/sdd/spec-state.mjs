// The rules: derives Tracks, Phase, the resume step, ready and landable from a spec's files and its repositories.
import { basename } from 'node:path'
import { resumeStep, toFix, unanswered } from './markdown-lines.mjs'
import { brainOf, localOnly, readCap, readRepos, readSpecLines, readTracks, resolveSpec, rootOf } from './spec-folder.mjs'
import { branchPrefix, git, isAncestor, repoState } from './git.mjs'

/**
 * Derives each milestone's state, resume step, readiness and landability, and each track's next milestone, by
 * build's **Tracks** and **Phase** and LAND.md's opening paragraph. Pure: `repo(slug)` gives a track's git state.
 */
export const derive = ({ tracks, layout, repos, repo = () => ({ git: false }) }) => {
  const order = [...repos, ...tracks.map((t) => t.slug).filter((s) => !repos.includes(s)).sort()]
  const bySlug = new Map(tracks.map((t) => [t.slug, t]))
  const problems = []

  // Ticket lookup: a bare NNN names a ticket of its own track (of the whole spec in the flat layout).
  const allTickets = tracks.flatMap((t) => t.milestones.flatMap((m) => m.tickets.map((k) => ({ ...k, track: t.slug, milestone: m }))))
  const findTicket = (fromTrack, id) =>
    layout === 'flat' && id.track === null
      ? allTickets.filter((k) => k.n === id.n)
      : allTickets.filter((k) => k.track === (id.track ?? fromTrack) && k.n === id.n)
  const findMilestone = (id) => bySlug.get(id.track)?.milestones.find((m) => m.n === id.n)
  const msId = (track, m) => `${track}/${m.n}`

  for (const t of tracks) {
    for (const m of t.milestones) {
      m.state = m.squash === null ? 'open' : m.landed === null ? 'unlanded' : 'landed'
      m.ticketsDone = m.tickets.length > 0 && m.tickets.every((k) => k.status === 'done')
      m.nextTicket = m.tickets.find((k) => k.status !== 'done')?.n ?? null
      m.resume = m.state === 'open' ? resumeStep(m.phase, m.ticketsDone) : m.state === 'unlanded' ? 'land' : null
    }
  }

  // Ready: every earlier milestone of its track squashed, and every milestone its Builds after names. A ticket's
  // Depends on naming another track's ticket predates Builds after: it holds its milestone the same way, and
  // `migrate` lists the Builds after it stands for, by MIGRATE.md's **Builds after**.
  const migrate = []
  for (const t of tracks) {
    t.milestones.forEach((m, i) => {
      m.after = []
      for (const id of m.buildsAfter) {
        if (id.bad) { problems.push(`${msId(t.slug, m)}: Builds after has an unreadable entry "${id.bad}"`); continue }
        if (id.track === null || id.track === t.slug) { problems.push(`${msId(t.slug, m)}: Builds after ${id.track ? `${id.track}/` : ''}${id.n} names its own track, which builds in number order`); continue }
        const dep = findMilestone(id)
        if (!dep) { problems.push(`${msId(t.slug, m)}: Builds after ${id.track}/${id.n} names no milestone`); continue }
        m.after.push({ track: id.track, m: dep })
      }
      const lifted = new Set()
      for (const k of m.tickets) {
        for (const id of k.dependsOn) {
          if (id.bad) { problems.push(`${msId(t.slug, m)}: ticket ${k.n} has an unreadable Depends on entry "${id.bad}"`); continue }
          const found = findTicket(t.slug, id)
          if (found.length !== 1) {
            problems.push(`${t.slug}/${m.n} ticket ${k.n}: Depends on ${id.track ? `${id.track}/` : ''}${id.n} names ${found.length ? 'several tickets' : 'no ticket'}`)
            continue
          }
          const dep = found[0]
          if (dep.track === t.slug) continue
          lifted.add(msId(dep.track, dep.milestone))
          if (!m.after.some((a) => a.m === dep.milestone)) m.after.push({ track: dep.track, m: dep.milestone })
        }
      }
      if (lifted.size && layout === 'tracks') migrate.push({ milestone: msId(t.slug, m), buildsAfter: [...new Set([...m.buildsAfter.filter((id) => !id.bad).map((id) => `${id.track}/${id.n}`), ...[...lifted].sort()])] })
      if (m.state !== 'open') return
      const waits = t.milestones.slice(0, i).filter((e) => e.squash === null).map((e) => msId(t.slug, e))
      for (const a of m.after) if (a.m.squash === null) waits.push(msId(a.track, a.m))
      m.waitsOn = [...new Set(waits)]
      m.ready = m.waitsOn.length === 0
    })
  }

  // A cycle through Builds after and each track's number order leaves every milestone on it waiting forever.
  const trackOf = new Map(tracks.flatMap((t) => t.milestones.map((m) => [m, t.slug])))
  const color = new Map()
  const visit = (m, path) => {
    color.set(m, 'grey')
    const t = bySlug.get(trackOf.get(m))
    const prev = t.milestones[t.milestones.indexOf(m) - 1]
    for (const next of [...(prev ? [prev] : []), ...m.after.map((a) => a.m)]) {
      if (color.get(next) === 'grey') {
        const loop = [...path.slice(path.indexOf(next)), m, next].map((x) => msId(trackOf.get(x), x))
        problems.push(`Builds after makes a cycle, so none of it can start: ${[...new Set(loop)].join(' → ')}`)
      } else if (!color.has(next)) visit(next, [...path, m])
    }
    color.set(m, 'black')
  }
  for (const m of trackOf.keys()) if (!color.has(m)) visit(m, [])

  // Landable: squashed, every earlier milestone of its track landed or landable, every Lands after and Builds after landed.
  for (const t of tracks) {
    let chain = true
    for (const m of t.milestones) {
      if (m.state === 'landed') continue
      if (m.state === 'open') { chain = false; continue }
      const after = m.landsAfter.filter((id) => !id.bad).map((id) => ({ id, ms: findMilestone(id) }))
      for (const a of after) if (!a.ms) problems.push(`${msId(t.slug, m)}: Lands after ${a.id.track}/${a.id.n} names no milestone`)
      for (const a of m.after) if (!after.some((b) => b.ms === a.m)) after.push({ id: { track: a.track, n: a.m.n }, ms: a.m })
      m.landsAfterOpen = after.filter((a) => !a.ms || a.ms.landed === null).map((a) => `${a.id.track}/${a.id.n}`)
      m.landable = chain && m.landsAfterOpen.length === 0
      chain = m.landable
    }
  }

  // Tracks, with what a call does next in each.
  const out = order.filter((s) => bySlug.has(s)).map((slug) => {
    const t = bySlug.get(slug)
    const g = repo(slug)
    const next = t.milestones.find((m) => m.state === 'open') ?? null
    const branch = (m) => `M${m.n}`
    const has = (m) => (g.git ? g.branches.some((b) => b.endsWith(`/${branch(m)}`)) : null)
    const track = {
      slug,
      repo: g,
      next: next ? next.n : null,
      landable: t.milestones.filter((m) => m.landable).map((m) => m.n),
      milestones: t.milestones.map((m) => ({
        n: m.n,
        folder: m.folder,
        title: m.title,
        state: m.state,
        phase: m.phase,
        resume: m.resume,
        ...(m.state === 'open' ? { ready: m.ready, waitsOn: m.waitsOn, ticketsDone: m.ticketsDone, nextTicket: m.nextTicket } : {}),
        ...(m.state === 'unlanded' ? { landable: m.landable, landsAfterOpen: m.landsAfterOpen } : {}),
        ...(m.state === 'unlanded' && g.git && g.base ? { onBase: isAncestor(g.root, m.squash, g.base) } : {}),
        squash: m.squash,
        landed: m.landed,
        buildsAfter: m.buildsAfter.filter((id) => !id.bad && id.track).map((id) => `${id.track}/${id.n}`),
        landsAfter: m.landsAfter.filter((id) => !id.bad).map((id) => `${id.track}/${id.n}`),
        branch: has(m),
        reviewCurrent: m.review?.head && g.git && has(m) ? git(g.root, ['rev-parse', `${branchPrefix(t.specFolder)}${branch(m)}`]) === m.review.head : null,
        unanswered: m.review?.unanswered ?? [],
        toFix: m.review?.toFix ?? [],
        tickets: m.tickets.map((k) => ({ n: k.n, file: k.file, status: k.status, dependsOn: k.dependsOn.filter((d) => !d.bad).map((d) => (d.track ? `${d.track}/${d.n}` : d.n)), commit: k.commit })),
      })),
    }
    return track
  })

  const queue = out.filter((t) => t.next && (() => { const m = t.milestones.find((x) => x.n === t.next); return m.ticketsDone || m.phase !== 'none' })())
    .map((t) => ({ track: t.slug, milestone: t.next, resume: t.milestones.find((x) => x.n === t.next).resume }))
  const dispatchable = out.filter((t) => t.next && (() => { const m = t.milestones.find((x) => x.n === t.next); return m.ready && m.phase === 'none' && !m.ticketsDone })())
    .map((t) => ({ track: t.slug, milestone: t.next, ticket: t.milestones.find((x) => x.n === t.next).nextTicket }))
  // The frontier: each track's next milestone, once it is ready or an earlier call started it.
  const frontier = out.filter((t) => t.next && (() => {
    const m = t.milestones.find((x) => x.n === t.next)
    return m.ready || m.phase !== 'none' || m.tickets.some((k) => k.status !== 'todo')
  })()).map((t) => ({ track: t.slug, milestone: t.next }))
  const all = out.flatMap((t) => t.milestones)

  return {
    tracks: out,
    closingQueue: queue,
    dispatchable,
    frontier,
    noneOpen: all.every((m) => m.state !== 'open'),
    allLanded: all.length > 0 && all.every((m) => m.state === 'landed'),
    allTodo: all.flatMap((m) => m.tickets).every((k) => k.status === 'todo'),
    migrate,
    problems: [...new Set(problems)],
  }
}

/** The whole state of one spec, as `state` prints it. */
export const specState = (specDir, { brain: given = brainOf(specDir), useGit = true } = {}) => {
  const brain = rootOf(given)
  const spec = readSpecLines(specDir)
  const { layout, tracks } = readTracks(specDir)
  const specFolder = basename(specDir)
  for (const t of tracks) t.specFolder = specFolder
  const clones = readRepos(brain)
  const slugs = [...new Set([...spec.repos, ...tracks.map((t) => t.slug)])]
  const repos = new Map(slugs.map((s) => [s, useGit ? repoState(clones[s], specFolder, spec.base[s]) : { root: clones[s] ?? null, git: false }]))

  const dependencies = spec.dependsOn.map((id) => {
    let dir
    try { dir = resolveSpec(id, brain) } catch { return { id, found: false } }
    const dep = readSpecLines(dir)
    const d = { id, folder: basename(dir), found: true, abandoned: dep.abandoned, landed: dep.landed, merged: dep.merged }
    if (dep.landed && useGit) {
      // A repository with a remote counts the dependency once its PR merged, by its Merged entry; a local-only one
      // once it landed.
      d.onBase = Object.fromEntries(Object.entries(dep.landed).map(([slug, landedSha]) => {
        const root = clones[slug]
        const base = dep.base[slug]
        const sha = localOnly(brain, slug) ? landedSha : dep.merged?.[slug]
        return [slug, !root ? 'unlinked' : !base ? 'no base' : !sha ? 'not merged' : isAncestor(root, sha, base)]
      }))
    }
    return d
  })

  const { cap, problem } = readCap(brain)
  const rename = [...repos.values()].flatMap((r) => r.rename ?? []).sort((a, b) => a.from.localeCompare(b.from))
  const derived = derive({ tracks, layout, repos: spec.repos, repo: (s) => repos.get(s) ?? { git: false } })
  return {
    spec: specFolder,
    dir: specDir,
    brain,
    brainHead: useGit ? git(brain, ['rev-parse', 'HEAD']) : null,
    layout,
    ...spec,
    cap,
    ...(problem ? { capProblem: problem } : {}),
    unlinked: slugs.filter((s) => !clones[s]),
    ...(rename.length ? { rename } : {}),
    dependencies,
    ...derived,
  }
}
