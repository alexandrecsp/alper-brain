// Briefs a sub-agent: its Context block by BRIEF.md, its dispatch, and the next ticket after a builder.
import { existsSync, readdirSync, statSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { RecallError, rank } from '../../../../shared/note-ranking.mjs'
import { specFolderOf } from '../../../../shared/brain-paths.mjs'
import { isNone, setLine } from './markdown-lines.mjs'
import { oneFolder, pathsFor, read, readMilestone, readRepos, readSpecLines, slash, tryWrite } from './spec-folder.mjs'
import { locate, verify } from './close-milestone.mjs'

/** This plugin's root: this file sits in skills/build/scripts/sdd/. */
const PLUGIN = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..')

export const AGENTS = ['builder', 'fixer', 'arbiter', 'standards-reviewer', 'spec-reviewer']

/** The brain's shared and draft `contract` notes (a one-folder brain's, all its notes) whose `repos` line names the slug: [{ path, repos }]. */
const contractNotes = (brain, slug) => {
  const out = []
  const walk = (dir) => {
    for (const n of existsSync(dir) ? readdirSync(dir) : []) {
      const p = join(dir, n)
      if (statSync(p).isDirectory()) walk(p)
      else if (n.endsWith('.md')) {
        const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(read(p))?.[1] ?? ''
        const repos = (/^repos:\s*\[(.*)\]\s*$/m.exec(fm)?.[1] ?? '').split(',').map((s) => s.trim()).filter(Boolean)
        if (/^type:\s*contract\s*$/m.test(fm) && repos.includes(slug)) out.push({ path: slash(p), repos })
      }
    }
  }
  const at = pathsFor(brain)
  for (const dir of oneFolder(brain) ? [at.notes] : [at.sharedNotes, at.drafts]) walk(dir)
  return out.sort((a, b) => a.path.localeCompare(b.path))
}

/** BRIEF.md's Context block, as its fenced template: the lines above `Rules:` and the rules from there. */
const briefTemplate = () => {
  const md = read(join(PLUGIN, 'skills', 'brain', 'references', 'BRIEF.md'))
  const block = /^## The Context block[\s\S]*?^```\r?\n([\s\S]*?)^```/m.exec(md)?.[1]
  if (!block) throw new Error('No Context block template in BRIEF.md')
  return block.replace(/\r/g, '').trimEnd()
}

/** The terms and decisions recall ranks, on the repository, for a ticket's title and body (its diagrams left out), as absolute paths. */
const domainNotesFor = (brain, slug, ticketPath) => {
  const query = read(ticketPath).replace(/^```[\s\S]*?^```/gm, '')
  try {
    return rank(brain, { repos: [slug], types: ['term', 'decision'], queries: [query] }).shown.map(({ n }) => slash(join(brain, n.path)))
  } catch (e) {
    if (e instanceof RecallError) return []
    throw e
  }
}

/**
 * The Context block by BRIEF.md for one of build's sub-agents on a ticket or milestone, every line filled from the
 * spec, the brain and the repository: what each agent reads and may write, by build's steps 5 to 9.
 */
export const contextBlock = (path, agent, { writes = [], branch: onBranch } = {}) => {
  if (!AGENTS.includes(agent)) throw new Error(`No Context block for ${agent}: one of ${AGENTS.join(', ')}`)
  const { specDir, brain, track, m, root, branch } = locate(path)
  const ticketPath = /\d{3}-[^/\\]+\.md$/.test(path) && !/milestone\.md$/i.test(path) ? slash(resolve(path)) : null
  const changes = agent === 'builder' || agent === 'fixer'
  if (agent === 'builder' && !ticketPath) throw new Error('A builder works on a ticket: give its path')
  const clones = readRepos(brain)
  const spec = readSpecLines(specDir)
  const at = (s) => `${s} at ${slash(clones[s] ?? '(not linked)')} (linked)`

  const contracts = agent === 'arbiter' || agent === 'standards-reviewer' ? contractNotes(brain, track) : []
  const also = new Set(changes
    ? [...m.buildsAfter, ...m.landsAfter].filter((id) => !id.bad && id.track && id.track !== track).map((id) => id.track)
    : agent === 'arbiter' ? contracts.flatMap((c) => c.repos).filter((s) => s !== track) : [])
  const card = pathsFor(brain).card(track)
  // Every agent takes the domain's terms and decisions from the brain's notes, so none is pointed at the repository's own.
  const docs = [
    ...['docs/STRUCTURE.md', ...(agent === 'standards-reviewer' ? ['CLAUDE.md', 'AGENTS.md'] : [])].map((f) => join(root, f)).filter((p) => existsSync(p)),
    ...(changes ? ['skills/code-design/references/project-structure/PROJECT-STRUCTURE.md', 'skills/code-design/references/module-design/MODULE-DESIGN.md'].map((f) => join(PLUGIN, f)) : []),
    ...(agent === 'fixer' ? [join(PLUGIN, 'agents', 'builder.md')] : []),
    ...(agent === 'standards-reviewer' ? [join(PLUGIN, 'skills', 'review-changes', 'references', 'SMELLS.md')] : []),
    ...(changes ? [join(PLUGIN, 'skills', 'build', 'scripts', 'sdd.mjs')] : []),
  ].map(slash)
  const brainNotes = isNone(spec.brainNotes) ? [] : spec.brainNotes.split(',').map((s) => s.trim()).filter(Boolean)
  const notes = [...new Set([...brainNotes, ...contracts.map((c) => c.path), ...(changes && ticketPath ? domainNotesFor(brain, track, ticketPath) : [])])]
  const msPath = slash(join(m.dir, 'milestone.md'))
  const own = ticketPath && changes ? `, the ticket file at ${ticketPath}` : ''
  const write = changes ? `files under ${slash(root)}${own}` : writes.length ? writes.map((w) => `the file at ${slash(resolve(w))}`).join(', ') : 'nothing'

  const values = {
    Brain: slash(brain),
    'Works in': `${track} at ${slash(root)} (${changes ? 'open' : 'linked'}), ${changes ? 'changes it' : 'reads it'}`,
    'Also reads': also.size ? [...also].map(at).join('; ') : 'none',
    Card: slash(card),
    Docs: docs.length ? docs.join(', ') : 'none',
    Notes: notes.length ? notes.join(', ') : 'none',
    Spec: ticketPath && (changes || agent === 'spec-reviewer') ? ticketPath : msPath,
    Branch: onBranch ?? branch,
    Writes: write,
  }
  return briefTemplate().replace(/^- \*\*([^:*]+):\*\* .*$/gm, (line, name) => (name in values ? `- **${name}:** ${values[name]}` : line))
}

/**
 * A dispatch in one call: writes the agent's Context block to `<milestone>/.context/<agent>[-<ticket>].md`, sets a
 * ticket's builder's ticket to `doing`, and returns the brief's opening, the **Works in** line
 * and the file holding the rest, followed by the paths the agent works on. When a sandbox refuses a write, the brief
 * holds the whole block instead, and stderr names the **Status** line the caller writes with Edit.
 */
export const dispatch = (path, agent, { writes = [], branch } = {}) => {
  const block = contextBlock(path, agent, { writes, branch })
  const { m } = locate(path)
  const ticket = /\d{3}-[^/\\]+\.md$/.test(path) && !/milestone\.md$/i.test(path) ? resolve(path) : null
  const file = join(m.dir, '.context', `${agent}${ticket ? `-${basename(ticket).slice(0, 3)}` : ''}.md`)
  const filed = tryWrite(file, `${block}\n`)
  if (agent === 'builder' && ticket && !tryWrite(ticket, setLine(read(ticket), 'Status', 'doing'))) {
    console.error(`not written: set **Status:** doing in ${slash(ticket)} with Edit`)
  }
  const worksIn = /^- \*\*Works in:\*\* .*$/m.exec(block)[0]
  return [
    ...(filed
      ? ['## Context', worksIn, `- The rest of this Context block, its rules included, is in ${slash(file)}: read it before anything else.`]
      : [block]),
    '',
    ...(ticket ? [`**Ticket:** ${slash(ticket)}`] : []),
    `**Milestone:** ${slash(join(m.dir, 'milestone.md'))}`,
    `**Spec:** ${slash(join(specFolderOf(m.dir), 'spec.md'))}`,
  ].join('\n')
}

/**
 * Build's step 3 on a builder's or fixer's report for a ticket, in one call: `verify`, then, when it holds, the
 * dispatch of the milestone's next ticket not done, or the word that its tickets are all done.
 */
export const next = (ticketPath, { commits = [], brainHead } = {}) => {
  const v = verify(ticketPath, { commits, brainHead })
  if (v.problems.length) return { ...v, next: null, done: false }
  const { m } = locate(ticketPath)
  const k = readMilestone(m.dir, null).tickets.find((t) => t.status !== 'done')
  if (!k) return { ...v, next: null, done: true }
  const p = join(m.dir, k.file)
  return { ...v, next: slash(p), brief: dispatch(p, 'builder'), done: false }
}
