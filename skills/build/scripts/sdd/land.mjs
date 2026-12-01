// Lands a track by LAND.md, and follows its merge by open-pr's **Follow the merge**.
import { spawnSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { appendLine, field, isNone, setLine } from './markdown-lines.mjs'
import { brainOf, cardField, read, readSpecLines, readTracks } from './spec-folder.mjs'
import { branchPrefix, git, isAncestor } from './git.mjs'
import { specState } from './spec-state.mjs'
import { run } from './close-milestone.mjs'

/** A repository's full suite by its card, `unit` then `e2e` unless `none`, run from its root. */
const fullSuite = (brain, slug) =>
  ['unit', 'e2e'].map((k) => cardField(brain, slug, k)).filter((c) => c && !isNone(c) && c !== 'null')

const runSuite = (root, commands) => {
  for (const c of commands) {
    const r = spawnSync(c, { cwd: root, shell: true, encoding: 'utf8' })
    if (r.status !== 0) return { ok: false, command: c, tail: `${r.stdout ?? ''}${r.stderr ?? ''}`.trimEnd().split('\n').slice(-40).join('\n') }
  }
  return { ok: true }
}

/**
 * LAND.md's **Land a track** in one call, for one track of a spec: records the landable milestones already on its
 * base, rebases its spec branch onto the base, follows each squash through the rebase into its **Squash** line, runs
 * the full suite at the last landable squash, fast-forwards the base to it, and records **Landings**, each **Landed**
 * and **Phase**, and the spec's **Landed** line once every milestone has landed. With `fold`, first folds the commits
 * a fixer made on the spec branch above the track's last squash into that squash. Returns { landed, stopped }: the
 * milestones it landed, and why it stopped, with `at` (`conflict`, `tip`, `below`, `dirty`, `dropped`) and the
 * suite's failing command and output.
 */
export const land = (specDir, slug, { fold = false } = {}) => {
  const brain = brainOf(specDir)
  const specFolder = basename(specDir)
  const specBranch = `${branchPrefix(specFolder)}spec`
  const st = specState(specDir, { brain })
  const t = st.tracks.find((x) => x.slug === slug)
  if (!t) throw new Error(`No track ${slug} in ${specFolder}`)
  const { root, base } = t.repo
  if (!t.repo.git) throw new Error(`${slug} is not linked to a git clone`)
  if (!base) throw new Error(`${slug} has no base branch: add it to spec.md's Base line`)
  const msOf = (n) => readTracks(specDir).tracks.find((x) => x.slug === slug).milestones.find((x) => x.n === n)
  const msFile = (n) => join(msOf(n).dir, 'milestone.md')
  const setMs = (n, name, value) => writeFileSync(msFile(n), setLine(read(msFile(n)), name, value, 'Lands after'))
  const specPath = join(specDir, 'spec.md')
  const landed = []

  const record = (ns) => {
    if (!ns.length) return
    const entry = `${slug} ${ns.length > 1 ? `${ns[0]}-${ns.at(-1)}` : ns[0]}`
    writeFileSync(specPath, appendLine(read(specPath), 'Landings', entry, '; ', 'Base'))
    for (const n of ns) { setMs(n, 'Landed', msOf(n).squash); setMs(n, 'Phase', 'landed') }
    landed.push(...ns)
  }
  const finish = (stopped) => {
    const all = readTracks(specDir).tracks.flatMap((x) => x.milestones.map((mm) => ({ slug: x.slug, mm })))
    if (!stopped && all.length && all.every((a) => a.mm.landed) && field(read(specPath), 'Landed') === null) {
      const last = (s) => all.filter((a) => a.slug === s).at(-1)?.mm.landed
      const entries = readSpecLines(specDir).repos.filter((s) => last(s)).map((s) => `${s}@${last(s)}`)
      writeFileSync(specPath, setLine(read(specPath), 'Landed', entries.join(', '), 'Base'))
    }
    return { landed, stopped: stopped ?? null }
  }

  const landable = t.milestones.filter((x) => x.landable)
  record(landable.filter((x) => x.onBase).map((x) => x.n))
  let rest = landable.filter((x) => !x.onBase).map((x) => x.n)
  if (!rest.length) return finish()
  if (git(root, ['status', '--porcelain']) !== '') return finish({ at: 'dirty', why: `${root} has uncommitted changes` })

  const unlanded = t.milestones.filter((x) => x.state === 'unlanded' && !x.onBase)
  if (fold) {
    const lastSq = unlanded.at(-1)
    run(root, ['checkout', '-q', specBranch])
    if (run(root, ['rev-parse', 'HEAD']) !== run(root, ['rev-parse', lastSq.squash])) {
      run(root, ['reset', '--soft', lastSq.squash])
      run(root, ['commit', '-q', '--amend', '--no-edit'])
      setMs(lastSq.n, 'Squash', run(root, ['rev-parse', 'HEAD']))
    }
  }

  const subjects = new Map(unlanded.map((x) => [x.n, git(root, ['log', '-1', '--format=%s', msOf(x.n).squash])]))
  if (spawnSync('git', ['-C', root, 'rebase', '-q', base, specBranch], { encoding: 'utf8' }).status !== 0) {
    const files = git(root, ['diff', '--name-only', '--diff-filter=U']) ?? ''
    spawnSync('git', ['-C', root, 'rebase', '--abort'])
    return finish({ at: 'conflict', why: `rebasing ${specBranch} onto ${base} conflicts in: ${files.split('\n').filter(Boolean).join(', ') || 'unknown files'}. Once the user rebases it by hand, the same /build lands it` })
  }
  const log = (git(root, ['log', '--format=%H%x09%(trailers:key=Sdd-Milestone,valueonly,separator=%x2C)%x09%s', `${base}..${specBranch}`]) ?? '').split('\n').filter(Boolean).map((l) => l.split('\t'))
  for (const x of unlanded) {
    const hit = log.find(([, trailer]) => trailer === `${specFolder}/${slug}/M${x.n}`) ?? log.find(([, trailer, s]) => !trailer && s === subjects.get(x.n))
    if (!hit) return finish({ at: 'dropped', why: `milestone ${x.n}'s squash is not on ${specBranch} after the rebase: the base may already hold it` })
    setMs(x.n, 'Squash', hit[0])
  }

  const head = msOf(rest.at(-1)).squash
  const tip = run(root, ['rev-parse', specBranch])
  run(root, ['checkout', '-q', '--detach', head])
  const suite = runSuite(root, fullSuite(brain, slug))
  if (!suite.ok) {
    run(root, ['checkout', '-q', specBranch])
    if (head !== tip) setMs(rest.at(-1), 'Phase', 'failed')
    return finish({ at: head === tip ? 'tip' : 'below', command: suite.command, tail: suite.tail, head })
  }
  run(root, ['checkout', '-q', base])
  run(root, ['merge', '-q', '--ff-only', head])
  run(root, ['checkout', '-q', specBranch])
  record(rest)
  return finish()
}

/**
 * open-pr's **Follow the merge** in one call, for one track of a landed spec: finds the commit on `origin/<base>`, as
 * last fetched, that holds the track's last landing (its **Landed** SHA when the remote kept it, as a fast-forward or
 * a merge commit does, else the `commit` its PR merged as, after a squash or rebase merge), brings the local base level
 * with `origin/<base>`, and writes `<slug>@<SHA>` into spec.md's **Merged** line. The local base drops only this
 * track's own squashes, which the remote holds under other SHAs, and only with `realign`. Returns { merged, moved,
 * drops, stopped }, `stopped.at` one of `unlanded`, `unfetched`, `open`, `foreign`, `realign` or `dirty`.
 */
export const merged = (specDir, slug, { commit, realign = false } = {}) => {
  const specFolder = basename(specDir)
  const st = specState(specDir)
  const t = st.tracks.find((x) => x.slug === slug)
  if (!t) throw new Error(`No track ${slug} in ${specFolder}`)
  const { root, base } = t.repo
  if (!t.repo.git) throw new Error(`${slug} is not linked to a git clone`)
  if (!base) throw new Error(`${slug} has no base branch in spec.md's Base line`)
  const stop = (at, why, more = {}) => ({ merged: null, moved: false, drops: [], stopped: { at, why }, ...more })
  const last = t.milestones.at(-1)
  if (!last || t.milestones.some((m) => !m.landed)) return stop('unlanded', `${slug} has milestones that have not landed: run /build first`)
  const remote = `refs/remotes/origin/${base}`
  if (git(root, ['rev-parse', '--verify', '-q', remote]) === null) return stop('unfetched', `origin/${base} is not fetched in ${root}`)
  const known = readSpecLines(specDir).merged?.[slug]
  const sha = [last.landed, commit, known].filter(Boolean).map((c) => git(root, ['rev-parse', '-q', '--verify', `${c}^{commit}`]))
    .find((c) => c && isAncestor(root, c, remote)) ?? null
  if (!sha) return stop('open', `origin/${base} does not hold ${slug}'s last landing yet: its PR has not merged`)

  const ahead = (git(root, ['log', '--format=%H%x09%(trailers:key=Sdd-Milestone,valueonly,separator=%x2C)%x09%s', `${remote}..refs/heads/${base}`]) ?? '')
    .split('\n').filter(Boolean).map((l) => l.split('\t'))
  const foreign = ahead.filter(([, trailer]) => !trailer.startsWith(`${specFolder}/${slug}/`))
  if (foreign.length) return stop('foreign', `${base} holds commits origin/${base} lacks that are not this track's: ${foreign.map(([h, , s]) => `${h.slice(0, 7)} ${s}`).join('; ')}`)
  const drops = ahead.map(([h, , s]) => `${h.slice(0, 7)} ${s}`)
  if (drops.length && !realign) return stop('realign', `${base} keeps this track's squashes, which origin/${base} holds under other SHAs`, { drops })

  const checkedOut = git(root, ['symbolic-ref', '--short', '-q', 'HEAD']) === base
  const tip = git(root, ['rev-parse', `refs/heads/${base}`])
  const target = git(root, ['rev-parse', remote])
  if (tip !== target) {
    if (checkedOut && git(root, ['status', '--porcelain']) !== '') return stop('dirty', `${root} has uncommitted changes on ${base}`, { drops })
    if (checkedOut) run(root, ['reset', '-q', '--hard', target])
    else run(root, ['branch', '-f', base, target])
  }
  const specPath = join(specDir, 'spec.md')
  const entries = { ...(readSpecLines(specDir).merged ?? {}), [slug]: sha }
  const order = [...readSpecLines(specDir).repos, ...Object.keys(entries)].filter((s, i, all) => s in entries && all.indexOf(s) === i)
  writeFileSync(specPath, setLine(read(specPath), 'Merged', order.map((s) => `${s}@${entries[s]}`).join(', '), 'Landed'))
  return { merged: sha, moved: tip !== target, drops, stopped: null }
}
