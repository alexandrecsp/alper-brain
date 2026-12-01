// Closes a milestone: its commit key, the squash into the spec's branch, and the check that a ticket is done.
import { spawnSync } from 'node:child_process'
import { existsSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { specFolderOf } from '../../../../shared/brain-paths.mjs'
import { commitOf, field, isNone, orNull, setLine } from './markdown-lines.mjs'
import { brainOf, pathsFor, read, readRepos, readSpecLines, readTracks } from './spec-folder.mjs'
import { branchPrefix, git, isAncestor } from './git.mjs'

/** The milestone a ticket or milestone path names: { specDir, specFolder, brain, track, m, root, branch }. */
export const locate = (path) => {
  const p = resolve(path)
  const msDir = /\.md$/i.test(p) ? resolve(p, '..') : p
  const specDir = specFolderOf(msDir)
  if (!specDir || !existsSync(join(specDir, 'spec.md'))) throw new Error(`No spec.md above ${path}`)
  const brain = brainOf(specDir)
  const t = readTracks(specDir).tracks.find((x) => x.milestones.some((m) => resolve(m.dir) === msDir))
  if (!t) throw new Error(`${path} is not in a milestone of ${basename(specDir)}`)
  const m = t.milestones.find((x) => resolve(x.dir) === msDir)
  const root = readRepos(brain)[t.slug]
  if (!root) throw new Error(`${t.slug} is not in ${pathsFor(brain).reposJson}`)
  const specFolder = basename(specDir)
  return { specDir, specFolder, brain, track: t.slug, m, root, branch: `${branchPrefix(specFolder)}M${m.n}` }
}

/** The commit key for a repository, by the commit skill's step 1 from spec.md's **Key** line and its card. */
export const commitKey = (keyLine, slug, card) => {
  let key = keyLine
  if (!isNone(key) && /^[\w.-]+:\s/.test(key)) {
    const entry = key.split(',').map((e) => e.trim()).find((e) => e.startsWith(`${slug}:`))
    key = entry ? entry.slice(slug.length + 1).trim() : null
  }
  if (isNone(key)) return null
  const p = card === null ? undefined : /^commitKeyPattern:\s*(.*)$/m.exec(card)?.[1].trim()
  if (p === 'null') return null
  if (p) {
    const pattern = p.startsWith('"') ? JSON.parse(p) : p.replace(/^'|'$/g, '')
    if (!new RegExp(`^(?:${pattern})$`).test(key)) throw new Error(`Key ${key} does not fully match ${slug}'s commitKeyPattern ${pattern}`)
  }
  return key
}

export const run = (root, args, input) => {
  const r = spawnSync('git', ['-C', root, ...args], { encoding: 'utf8', input })
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${(r.stderr || r.stdout).trim().split('\n').slice(-3).join(' / ')}`)
  return r.stdout.trim()
}

/**
 * After a squash is recorded: marks each ticket's **Commit** line `(squashed into M<NNN>)`, since its commit leaves every
 * branch, then deletes the milestone's branch. Safe to run again. Returns what it could not do, as warnings.
 */
const retire = (m, root, branch) => {
  const warnings = []
  for (const k of m.tickets) {
    const p = join(m.dir, k.file)
    const t = read(p)
    const v = orNull(field(t, 'Commit'))
    if (!v || /\(squashed into /.test(v)) continue
    try { writeFileSync(p, setLine(t, 'Commit', `${v} (squashed into M${m.n})`)) }
    catch (e) { warnings.push(`not written: ${p} (${e.code ?? e.message}): write **Commit:** ${v} (squashed into M${m.n}) into it`) }
  }
  if (spawnSync('git', ['-C', root, 'rev-parse', '--verify', '--quiet', `refs/heads/${branch}`]).status === 0) {
    if (git(root, ['rev-parse', '--abbrev-ref', 'HEAD']) === branch) warnings.push(`${branch} is checked out in ${root}, so it was kept: delete it once another branch is`)
    else {
      const r = spawnSync('git', ['-C', root, 'branch', '-D', branch], { encoding: 'utf8' })
      if (r.status !== 0) warnings.push(`${branch} was kept: ${(r.stderr || r.stdout).trim()}`)
    }
  }
  return warnings
}

/**
 * Build's step 10 in one call: squashes the milestone's branch into the spec's branch as one keyed commit with its
 * Sdd-Milestone trailer, writes `squash` into its **Phase** and the commit into **Squash**, then retires the
 * milestone's branch and marks its tickets' commits. Returns the SHA and the warnings.
 */
export const squash = (path, { title, details = [], key: given }) => {
  const { specDir, specFolder, brain, track, m, root, branch } = locate(path)
  const msPath = join(m.dir, 'milestone.md')
  if (m.squash) return { sha: m.squash, already: true, warnings: retire(m, root, branch) }
  if (!title) throw new Error('No --title for the squash commit')
  const spec = readSpecLines(specDir)
  const cardPath = pathsFor(brain).card(track)
  const key = commitKey(given ?? spec.key, track, existsSync(cardPath) ? read(cardPath) : null)
  const subject = key ? `${key}: ${title}` : title
  if (subject.length > 72) throw new Error(`The subject is ${subject.length} characters; the commit skill allows 72: ${subject}`)
  if (run(root, ['status', '--porcelain']) !== '') throw new Error(`${root} has uncommitted changes`)
  const specBranch = `${branchPrefix(specFolder)}spec`
  run(root, ['checkout', '-q', specBranch])
  let sha
  if (run(root, ['diff', specBranch, branch]) === '') sha = run(root, ['rev-parse', 'HEAD'])
  else {
    run(root, ['merge', '--squash', branch])
    const body = details.length ? `\n\n${details.map((d) => `- ${d}`).join('\n')}` : ''
    run(root, ['commit', '-q', '-F', '-'], `${subject}${body}\n\nSdd-Milestone: ${specFolder}/${track}/M${m.n}\n`)
    sha = run(root, ['rev-parse', 'HEAD'])
  }
  // The lines go last, so a file this process cannot write still leaves the squash committed and its SHA reported.
  try {
    writeFileSync(msPath, setLine(setLine(read(msPath), 'Phase', 'squash', 'Lands after'), 'Squash', sha))
  } catch (e) {
    throw new Error(`squashed: ${sha}, but ${msPath} could not be written (${e.code ?? e.message}): write **Phase:** squash and **Squash:** ${sha} into it`)
  }
  return { sha, already: false, warnings: retire(m, root, branch) }
}

/**
 * BRIEF.md's **After a sub-agent that changes a repository reports**, in one call, for the milestone a ticket or
 * milestone path names: the repository is on its branch and clean, each commit (and a ticket's **Commit**) is on
 * that branch, and the brain has no change and, given one, is still at `brainHead`.
 */
export const verify = (path, { commits = [], brainHead, branch: onBranch } = {}) => {
  const { root, branch: msBranch, brain } = locate(path)
  const branch = onBranch ?? msBranch
  const problems = []
  const ticket = /\d{3}-[^/\\]+\.md$/.test(path) && !/milestone\.md$/.test(path) ? read(resolve(path)) : null
  const shas = [...commits, ...(ticket && commitOf(ticket) ? [commitOf(ticket)] : [])]
  const head = git(root, ['rev-parse', '--abbrev-ref', 'HEAD'])
  if (head !== branch) problems.push(`${root} is on ${head}, not ${branch}`)
  for (const sha of new Set(shas)) {
    if (spawnSync('git', ['-C', root, 'cat-file', '-e', `${sha}^{commit}`]).status !== 0) problems.push(`commit ${sha} is not in ${root}`)
    else if (!isAncestor(root, sha, 'HEAD')) problems.push(`commit ${sha} is not on ${head}`)
  }
  const dirty = git(root, ['status', '--porcelain'])
  if (dirty) problems.push(`${root} has uncommitted changes: ${dirty.split('\n').slice(0, 5).join(', ')}`)
  if (git(brain, ['rev-parse', '--git-dir']) !== null) {
    // The brain ignores every pipeline file, so any change git shows in its folder is a shared file's.
    const changed = git(brain, ['status', '--porcelain', '--', '.'])
    if (changed) problems.push(`the brain has changes: ${changed.split('\n').slice(0, 5).join(', ')}`)
    const bh = git(brain, ['rev-parse', 'HEAD'])
    if (brainHead && bh !== brainHead) problems.push(`the brain moved from ${brainHead} to ${bh}`)
  }
  const status = ticket ? field(ticket, 'Status') : null
  const commit = ticket ? commitOf(ticket) : null
  if (ticket && (status !== 'done' || !commit)) problems.push(`the ticket is ${status ?? 'without a Status'} with Commit ${commit ?? 'none'}, not done with its commit`)
  return { problems, status, commit }
}
