// A builder's digest: what a ticket's builder needs from the tickets and milestones around it (`sdd brief`).
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { specFolderOf } from '../../../../shared/brain-paths.mjs'
import { escape, field, ids, lineRe } from './markdown-lines.mjs'
import { brainOf, read, readRepos, readTracks } from './spec-folder.mjs'

const section = (md, name) => {
  const m = new RegExp(`^##\\s+${escape(name)}\\s*$([\\s\\S]*?)(?=^##\\s|(?![\\s\\S]))`, 'm').exec(md)
  return m ? m[1].trim() : ''
}

const notesOf = (ticketMd) => section(ticketMd, 'Notes').replace(/^Left empty;.*$/m, '').trim()

/** The files a commit changed, as a fenced `git show --stat`, or a line saying the commit is not in the repository. */
const changed = (what, sha, root) => {
  const r = spawnSync('git', ['-C', root, 'show', '--stat=200', '--format=', sha], { encoding: 'utf8' })
  const files = r.status === 0 ? r.stdout.replace(/^\n+|\s+$/g, '') : null
  return files ? `Files its ${what} changed:\n\n\`\`\`\n${files}\n\`\`\`` : `Its ${what} ${sha} is not in ${root}.`
}

/**
 * What a ticket's builder needs from around it, as Markdown: its milestone's Delivers, Done when, Builds after and
 * Lands after; for each earlier ticket of its milestone and each ticket its Depends on names, its status, commit,
 * Notes and the files that commit changed; and for each milestone its Builds after names, its Delivers, squash, the
 * files that squash changed and its tickets' Notes. The ticket itself, spec.md and the diffs stay on disk.
 */
export const ticketDigest = (ticketPath, { useGit = true } = {}) => {
  const path = resolve(ticketPath)
  const msDir = resolve(path, '..')
  const specDir = specFolderOf(msDir)
  if (!specDir || !existsSync(join(specDir, 'spec.md'))) throw new Error(`No spec.md above ${ticketPath}`)
  const brain = brainOf(specDir)
  const { layout, tracks } = readTracks(specDir)
  const clones = readRepos(brain)
  const all = tracks.flatMap((t) => t.milestones.flatMap((m) => m.tickets.map((k) => ({ ...k, track: t.slug, milestone: m }))))
  const self = all.find((k) => resolve(k.milestone.dir, k.file) === path)
  if (!self) throw new Error(`${ticketPath} is not a ticket of ${basename(specDir)}`)
  const m = self.milestone
  const md = read(join(m.dir, 'milestone.md'))

  const picked = new Map()
  const add = (k) => { if (k && k !== self) picked.set(`${k.track}/${k.n}`, k) }
  for (const k of m.tickets) if (k.n < self.n) add(all.find((a) => a.milestone === m && a.n === k.n))
  for (const id of self.dependsOn) {
    if (id.bad) continue
    add(all.find((a) => (layout === 'flat' && id.track === null ? true : a.track === (id.track ?? self.track)) && a.n === id.n))
  }

  const out = [
    `# Around ticket ${self.track}/${self.n}: ${self.title}`,
    '',
    `Spec \`${basename(specDir)}\`. Read the ticket itself in full; read spec.md, and a commit's diff (\`git -C <root> show <commit> -- <path>\`), only for what this leaves open.`,
    '',
    `## Milestone ${m.n}: ${m.title}`,
    '',
    ...['Delivers', 'Done when', 'Builds after', 'Lands after'].map((f) => `**${f}:** ${lineRe(f).exec(md)?.[1].trim() ?? 'none'}`),
    '',
    '## Tickets it builds on',
    '',
  ]
  if (!picked.size) out.push('None: it is the first ticket of its milestone and depends on none.')
  for (const k of [...picked.values()].sort((a, b) => (a.track + a.n).localeCompare(b.track + b.n))) {
    const text = read(join(k.milestone.dir, k.file))
    const root = clones[k.track]
    out.push(`### ${k.track}/${k.n}: ${k.title}`, '', `**Status:** ${k.status} · **Commit:** ${k.commit ?? 'none'}${root ? ` · **Root:** ${root}` : ''}`, '')
    out.push('Notes:', '', notesOf(text) || 'none', '')
    if (useGit && k.commit && root) out.push(changed('commit', k.commit, root), '')
  }

  // The milestones of other tracks its milestone builds after: squashed, so their code is final on their spec branch.
  const after = ids(field(md, 'Builds after')).filter((id) => !id.bad && id.track && id.track !== self.track)
  if (after.length) out.push('## Milestones it builds after', '')
  for (const id of after) {
    const dep = tracks.find((t) => t.slug === id.track)?.milestones.find((x) => x.n === id.n)
    if (!dep) { out.push(`### ${id.track}/${id.n}`, '', 'Names no milestone of this spec.', ''); continue }
    const root = clones[id.track]
    out.push(`### ${id.track}/${dep.n}: ${dep.title}`, '', `**Delivers:** ${field(read(join(dep.dir, 'milestone.md')), 'Delivers') ?? 'none'}`, `**Squash:** ${dep.squash ?? 'none'}${root ? ` · **Root:** ${root}` : ''}`, '')
    if (useGit && dep.squash && root) out.push(changed('squash', dep.squash, root), '')
    for (const k of dep.tickets) {
      const notes = notesOf(read(join(dep.dir, k.file)))
      if (notes && !/^none\.?$/i.test(notes)) out.push(`Notes of ${id.track}/${k.n} ${k.title}:`, '', notes, '')
    }
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n'
}
