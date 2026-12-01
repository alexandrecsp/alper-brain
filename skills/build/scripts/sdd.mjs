#!/usr/bin/env node
// Reads and writes a spec's pipeline files by the brain's FORMAT.md **Specs** and build's SKILL.md, so the rules
// a script can decide (Tracks, Phase, landable, the dependency checks, the cap) are decided the same way every call.
//
//   node sdd.mjs state <spec-id|spec-folder> [--brain <brain>] [--no-git]
//     Prints the spec as JSON: its lines, its dependencies, the cap, and per track its milestones with each one's
//     state (open, unlanded, landed), the step it resumes at, whether it is ready or landable, the frontier a call
//     builds, and, read from git through the brain's repos.json, whether its branch exists and the repository is clean,
//     and, while its base is still to be defined, the release branches RELEASE.md's **Offer** gives.
//   node sdd.mjs brief <ticket-file> [--no-git]
//     Prints, as Markdown, what the ticket's builder needs from around it: its milestone's lines, the Notes and
//     changed files of each earlier ticket of its milestone and each ticket its Depends on names, and each
//     milestone its milestone's Builds after names, with its squash's changed files and its tickets' Notes.
//   node sdd.mjs set <file> <Line> <value> [--after <Line>]
//     Sets a `**Line:** value` line; when the file has none, creates it under the --after line, else fails.
//   node sdd.mjs append <file> <Line> <entry> [--sep '; '] [--after <Line>]
//     Appends an entry to a line, skipping one the line already ends with, as `land` does for **Landings**.
//   node sdd.mjs mark <review.md> <ID> "<Line>: <value>" [<ID> "<Line>: <value>"]...
//     Writes `**Line:** value` under each finding named, replacing that line when the finding already has one:
//     build's Answer, Fixed and Not fixed lines. Then prints the review's `unanswered` and `toFix`.
//   node sdd.mjs review <review.md> --title <t> --fixed <sha> --head <sha> [--summary <file>] <section-file>...
//     review-changes' step 6: writes review.md from the section files its sub-agents wrote
//     (review.<standards|spec|consumers>[.<slug>].md), numbering each axis straight on, under a Summary: the file
//     given, or one drawn from the files' counts and `## Map` rows. Deletes the files it read, then prints the
//     Summary's line and the review's `unanswered` and `toFix`. Refuses a review.md that holds Answer lines.
//   node sdd.mjs squash <milestone-folder|milestone.md> --title <title> [--detail <bullet>]... [--key <key|none>]
//     Build's step 10: squashes the milestone's branch into the spec's as one commit keyed by
//     the commit skill's step 1 (or --key, `none` for no key), with its Sdd-Milestone trailer, and writes it into
//     Phase and Squash. Idempotent.
//   node sdd.mjs verify <ticket|milestone.md> [--commit <sha>]... [--brain-head <sha>] [--branch <b>]
//     BRIEF.md's check after a sub-agent that changes a repository, and for a ticket that it is done with its commit:
//     prints the ticket's Status and Commit, then `ok`, or each problem and exits 1.
//   node sdd.mjs context <ticket|milestone.md> --agent <builder|fixer|arbiter|standards-reviewer|spec-reviewer> [--writes <f>]...
//     Prints the agent's Context block by BRIEF.md, every line filled from the spec, the brain and the repository.
//   node sdd.mjs dispatch <ticket|milestone.md> --agent <…> [--writes <f>]... [--branch <b>]
//     Writes that block to the milestone's .context/ folder, sets a builder's ticket to doing, and prints the brief's
//     opening: the Works in line, the block's file, and the paths the agent works on.
//   node sdd.mjs next <ticket> [--commit <sha>]... [--brain-head <sha>]
//     `verify` for a builder's or fixer's ticket, then `dispatch` of its milestone's next ticket, or that all are done.
//   node sdd.mjs land <spec-id|spec-folder> --track <slug> [--brain <brain>] [--fold]
//     LAND.md's **Land a track**: rebase, follow each squash, full suite, fast-forward the base, record the landing.
//     Exits 1 with `stopped: <why>` when it cannot; --fold first folds a fixer's commits into the track's last squash.
//   node sdd.mjs lock <spec-id|spec-folder> [--brain <brain>] [--take]
//     Build's **Locks**: claims each repository the spec still changes in the brain's .local/locks/<slug>.json. Exits 1 with a
//     `held:` line per repository another spec's build holds, unless --take. `unlock` releases this spec's claims.
//   node sdd.mjs merged <spec-id|spec-folder> --track <slug> [--brain <brain>] [--commit <sha>] [--realign]
//     open-pr's **Follow the merge**: once origin/<base> (as last fetched) holds the track's last landing, or the
//     PR's merge --commit, brings the local base level with it and records spec.md's **Merged** entry. Exits 1 with
//     `stopped: <why>`, and `drops:` lines for the squashes --realign would drop from the local base.
//
// Exits 1 with one line on stderr when it cannot read or write what it was given.
// The command line only: each command's work sits in a module of sdd/, named for what it reads or writes.
import { existsSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { layoutProblem, specFolderOf } from '../../../shared/brain-paths.mjs'
import { appendLine, field, markFinding, setLine, toFix, unanswered } from './sdd/markdown-lines.mjs'
import { brainOf, read, resolveSpec, rootOf } from './sdd/spec-folder.mjs'
import { specState } from './sdd/spec-state.mjs'
import { ticketDigest } from './sdd/ticket-digest.mjs'
import { assembleReview } from './sdd/review.mjs'
import { squash, verify } from './sdd/close-milestone.mjs'
import { AGENTS, contextBlock, dispatch, next } from './sdd/agent-context.mjs'
import { land, merged } from './sdd/land.mjs'
import { lock, unlock } from './sdd/locks.mjs'

// --- the brain's layout ---------------------------------------------------------------------------------------

// The brain a command works on, where it resolves it: the spec folder or the ticket path it is given sits in it, else its --brain, else
// the current folder. Null for a command that reads no brain (set, append, mark, review) or when no brain holds BRAIN.md.
const brainOfCommand = (cmd, pos, opts) => {
  let root = null
  if (['state', 'land', 'lock', 'unlock', 'merged'].includes(cmd) && pos[0]) {
    root = existsSync(join(resolve(pos[0]), 'spec.md')) ? brainOf(resolve(pos[0])) : rootOf(resolve(opts.brain ?? '.'))
  } else if (['brief', 'verify', 'context', 'dispatch', 'next', 'squash'].includes(cmd) && pos[0]) {
    const spec = specFolderOf(resolve(pos[0]))
    root = spec && brainOf(spec)
  }
  return root && existsSync(join(root, 'BRAIN.md')) ? root : null
}

// --- the command line -----------------------------------------------------------------------------------------

const main = (argv) => {
  const [cmd, ...rest] = argv
  const opts = {}
  const pos = []
  const many = { detail: [], commit: [], writes: [] }
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--no-git') opts.noGit = true
    else if (['--fold', '--full', '--realign', '--take'].includes(rest[i])) opts[rest[i].slice(2)] = true
    else if (rest[i].slice(2) in many) many[rest[i].slice(2)].push(rest[++i])
    else if (rest[i].startsWith('--')) opts[rest[i].slice(2)] = rest[++i]
    else pos.push(rest[i])
  }
  const brainToCheck = brainOfCommand(cmd, pos, opts)
  const problem = brainToCheck && layoutProblem(brainToCheck)
  if (problem) throw new Error(problem)
  if (cmd === 'mark' && pos.length >= 3 && pos.length % 2 === 1) {
    const [file, ...pairs] = pos
    let md = read(file)
    for (let i = 0; i < pairs.length; i += 2) {
      const m = /^([^:]+):\s*([\s\S]*)$/.exec(pairs[i + 1])
      if (!m) throw new Error(`"${pairs[i + 1]}" is not "<Line>: <value>"`)
      md = markFinding(md, pairs[i], m[1].trim(), m[2].trim())
    }
    writeFileSync(file, md)
    console.log(`${file}: marked ${pairs.filter((_, i) => i % 2 === 0).join(', ')}`)
    console.log(`unanswered: ${unanswered(md).join(', ') || 'none'}`)
    console.log(`toFix: ${toFix(md).join(', ') || 'none'}`)
    return
  }
  if (cmd === 'review' && pos.length >= 2 && opts.title && opts.fixed && opts.head) {
    const [target, ...files] = pos
    if (existsSync(target) && /\*\*Answer:\*\*/.test(read(target))) throw new Error(`${target} holds Answer lines: keep this report in chat`)
    const sections = files.map((f) => {
      const m = /^review\.(standards|spec|consumers)(?:\.([\w.-]+))?\.md$/.exec(basename(f))
      if (!m) throw new Error(`${f} is not named review.<standards|spec|consumers>[.<slug>].md`)
      return { axis: m[1], slug: m[2] ?? null, text: read(f) }
    })
    const r = assembleReview({ title: opts.title, fixed: opts.fixed, head: opts.head, summary: opts.summary ? read(opts.summary) : null, sections })
    writeFileSync(target, r.text)
    for (const f of [...files, ...(opts.summary ? [opts.summary] : [])]) if (resolve(f) !== resolve(target)) rmSync(f)
    console.log(`${target}: ${Object.entries(r.counts).map(([a, n]) => `${a} ${n}`).join(', ')}`)
    for (const line of r.renumbered) console.log(`renumbered ${line}`)
    if (!opts.summary) console.log(/^## Summary\n\n(.*)$/m.exec(r.text)?.[1] ?? '')
    console.log(`unanswered: ${unanswered(r.text).join(', ') || 'none'}`)
    console.log(`toFix: ${toFix(r.text).join(', ') || 'none'}`)
    return
  }
  if (cmd === 'context' && pos.length === 1 && opts.agent) {
    console.log(contextBlock(pos[0], opts.agent, { writes: many.writes, branch: opts.branch }))
    return
  }
  if (cmd === 'dispatch' && pos.length === 1 && opts.agent) {
    console.log(dispatch(pos[0], opts.agent, { writes: many.writes, branch: opts.branch }))
    return
  }
  if (cmd === 'next' && pos.length === 1) {
    const r = next(pos[0], { commits: many.commit, brainHead: opts['brain-head'] })
    if (r.status) console.log(`ticket: Status ${r.status}, Commit ${r.commit ?? 'none'}`)
    for (const p of r.problems) console.log(`problem: ${p}`)
    if (r.problems.length) process.exit(1)
    console.log('ok')
    console.log(r.done ? 'milestone: every ticket done' : `next: ${r.next}\n\n${r.brief}`)
    return
  }
  if (cmd === 'land' && pos.length === 1 && opts.track) {
    const brain = resolve(opts.brain ?? '.')
    const r = land(resolveSpec(pos[0], brain), opts.track, { fold: opts.fold })
    console.log(r.landed.length ? `landed: ${opts.track} ${r.landed.join(', ')}` : `landed: nothing in ${opts.track}`)
    if (r.stopped) {
      console.log(`stopped: ${r.stopped.at}${r.stopped.why ? `: ${r.stopped.why}` : ''}`)
      if (r.stopped.command) console.log(`failing: ${r.stopped.command} at ${r.stopped.head}\n${r.stopped.tail}`)
      process.exit(1)
    }
    return
  }
  if (cmd === 'lock' && pos.length === 1) {
    const r = lock(resolveSpec(pos[0], resolve(opts.brain ?? '.')), { take: opts.take })
    for (const h of r.held) console.log(`held: ${h.slug} by ${h.spec} since ${h.since}`)
    if (r.held.length) process.exit(1)
    if (r.unwritten.length) console.log(`not written: ${r.unwritten.join(', ')}, a read-only sandbox; go on`)
    console.log(`locked: ${r.locked.join(', ') || 'nothing'}`)
    return
  }
  if (cmd === 'unlock' && pos.length === 1) {
    console.log(`unlocked: ${unlock(resolveSpec(pos[0], resolve(opts.brain ?? '.'))).join(', ') || 'nothing'}`)
    return
  }
  if (cmd === 'merged' && pos.length === 1 && opts.track) {
    const brain = resolve(opts.brain ?? '.')
    const r = merged(resolveSpec(pos[0], brain), opts.track, { commit: many.commit[0], realign: opts.realign })
    for (const d of r.drops) console.log(`drops: ${d}`)
    if (r.stopped) {
      console.log(`stopped: ${r.stopped.at}: ${r.stopped.why}`)
      process.exit(1)
    }
    console.log(`merged: ${opts.track}@${r.merged}${r.moved ? ', base moved to origin' : ''}`)
    return
  }
  if (cmd === 'squash' && pos.length === 1) {
    const { sha, already, warnings } = squash(pos[0], { title: opts.title, details: many.detail, key: opts.key })
    console.log(already ? `already squashed: ${sha}` : `squashed: ${sha}`)
    for (const w of warnings) console.log(w.startsWith('not written:') ? w : `warning: ${w}`)
    return
  }
  if (cmd === 'verify' && pos.length === 1) {
    const r = verify(pos[0], { commits: many.commit, brainHead: opts['brain-head'], branch: opts.branch })
    if (r.status) console.log(`ticket: Status ${r.status}, Commit ${r.commit ?? 'none'}`)
    for (const p of r.problems) console.log(`problem: ${p}`)
    if (r.problems.length) process.exit(1)
    console.log('ok')
    return
  }
  if (cmd === 'state' && pos.length === 1) {
    const brain = resolve(opts.brain ?? '.')
    const dir = resolveSpec(pos[0], brain)
    const s = specState(dir, { useGit: !opts.noGit, ...(opts.brain ? { brain } : {}) })
    console.log(JSON.stringify(s, (k, v) => (v === null || (Array.isArray(v) && !v.length) ? undefined : v), 1))
    return
  }
  if (cmd === 'brief' && pos.length === 1) {
    process.stdout.write(ticketDigest(pos[0], { useGit: !opts.noGit }))
    return
  }
  if ((cmd === 'set' || cmd === 'append') && pos.length === 3) {
    const [file, name, value] = pos
    const md = read(file)
    const next = cmd === 'set' ? setLine(md, name, value, opts.after) : appendLine(md, name, value, opts.sep ?? '; ', opts.after)
    if (next === md) return console.log(`unchanged: ${file} **${name}:**`)
    writeFileSync(file, next)
    console.log(`${file}: **${name}:** ${field(next, name)}`)
    return
  }
  console.error('Usage: node sdd.mjs state <spec-id|spec-folder> [--brain <brain>] [--no-git]\n' +
    '       node sdd.mjs brief <ticket-file> [--no-git]\n' +
    '       node sdd.mjs set <file> <Line> <value> [--after <Line>]\n' +
    "       node sdd.mjs append <file> <Line> <entry> [--sep '; '] [--after <Line>]\n" +
    '       node sdd.mjs mark <review.md> <ID> "<Line>: <value>" [<ID> "<Line>: <value>"]...\n' +
    '       node sdd.mjs review <review.md> --title <t> --fixed <sha> --head <sha> [--summary <file>] <review.<axis>[.<slug>].md>...\n' +
    '       node sdd.mjs squash <milestone-folder|milestone.md> --title <title> [--detail <bullet>]... [--key <key|none>]\n' +
    '       node sdd.mjs verify <ticket|milestone.md> [--commit <sha>]... [--brain-head <sha>] [--branch <b>]\n' +
    `       node sdd.mjs context|dispatch <ticket|milestone.md> --agent <${AGENTS.join('|')}> [--writes <file>]... [--branch <b>]\n` +
    '       node sdd.mjs next <ticket> [--commit <sha>]... [--brain-head <sha>]\n' +
    '       node sdd.mjs land <spec-id|spec-folder> --track <slug> [--brain <brain>] [--fold]\n' +
    '       node sdd.mjs merged <spec-id|spec-folder> --track <slug> [--brain <brain>] [--commit <sha>] [--realign]\n' +
    '       node sdd.mjs lock|unlock <spec-id|spec-folder> [--brain <brain>] [--take]')
  process.exit(2)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(process.argv.slice(2)) } catch (e) { console.error(e.message); process.exit(1) }
}
