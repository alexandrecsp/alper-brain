#!/usr/bin/env node
// Moves a brain to layout LAYOUT, by the brain-migrate skill. It runs every step in order, each one only on what is
// still behind, so a run that stopped anywhere picks up by running again, and a second run prints `Nothing to move`.
// It moves what a rule decides; what needs judgment it lists under `needs:` and leaves for the model, and it writes
// BRAIN.md's layout line only once nothing is left behind.
// Run: node migrate.mjs <brain> [--dry-run]
//   --dry-run prints the plan and writes nothing. Exits 1 with one line when a step cannot run.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { LAYOUT, isOldPath, sharedLayoutOf } from './layout.mjs'
import { LAYERS, TYPES, loadBrain, parse } from '../notes.mjs'

// ---- Files

const isDir = (p) => existsSync(p) && statSync(p).isDirectory()
const list = (p) => (isDir(p) ? readdirSync(p).sort() : [])
const read = (p) => readFileSync(p, 'utf8')
const nameOf = (file) => file.replace(/\.md$/, '')

/** Moves a file, with git when git tracks it, so the move keeps its history. */
const move = (brain, from, to) => {
  mkdirSync(dirname(join(brain, to)), { recursive: true })
  const r = spawnSync('git', ['-C', brain, 'mv', from, to], { encoding: 'utf8' })
  if (r.status !== 0) renameSync(join(brain, from), join(brain, to))
}

/** Sets a frontmatter line, replacing the key's line, else inserting it after the first `after` key present. */
export const setLine = (text, key, value, after = []) => {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)
  if (!m) return `---\n${key}: ${value}\n---\n\n${text}`
  const lines = m[1].split(/\r?\n/)
  const at = lines.findIndex((l) => l.startsWith(`${key}:`))
  if (at >= 0) lines[at] = `${key}: ${value}`
  else {
    const anchor = after.map((k) => lines.findIndex((l) => l.startsWith(`${k}:`))).find((i) => i >= 0)
    lines.splice(anchor === undefined ? lines.length : anchor + 1, 0, `${key}: ${value}`)
  }
  return `---\n${lines.join('\n')}\n---${text.slice(m[0].length)}`
}

const hasKey = (text, key) => new RegExp(`^${key}:`, 'm').test(/^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? '')

// ---- Steps: each plans what is behind, as lines, and runs it. `needs` lines are left for the model.

/** Layout 0 kept this machine's part in `.sdd/`; layout 1 keeps it in `.brain/`. */
const brainFolder = {
  name: 'brain folder',
  plan: (brain) => {
    if (!isDir(join(brain, '.sdd'))) return []
    if (!existsSync(join(brain, '.brain'))) return ['rename .sdd/ to .brain/']
    // An empty .sdd/ still counts as behind (layout.mjs), so the run deletes it rather than leave it.
    if (!list(join(brain, '.sdd')).length) return ['delete .sdd/, which holds nothing']
    return list(join(brain, '.sdd')).map((e) => existsSync(join(brain, '.brain', e))
      ? `needs: .sdd/${e} · .brain/${e} exists too: ask the user which to keep, then delete the other`
      : `move .sdd/${e} to .brain/${e}`)
  },
  run: (brain) => {
    // The `.sdd/` line stays, so a teammate's `.sdd/` stays ignored until their own migrate moves it.
    const ignore = join(brain, '.gitignore')
    const text = existsSync(ignore) ? read(ignore) : ''
    if (!/^\.brain\/?\s*$/m.test(text)) writeFileSync(ignore, `${text}${text && !text.endsWith('\n') ? '\n' : ''}.brain/\n`)
    if (!existsSync(join(brain, '.brain'))) {
      renameSync(join(brain, '.sdd'), join(brain, '.brain'))
      return
    }
    for (const e of list(join(brain, '.sdd'))) {
      if (!existsSync(join(brain, '.brain', e))) renameSync(join(brain, '.sdd', e), join(brain, '.brain', e))
    }
    if (!list(join(brain, '.sdd')).length) rmSync(join(brain, '.sdd'), { recursive: true })
  },
}

/**
 * Layout 0 kept a repository's card and authored notes in repos/<slug>/, its explored notes in repos/<slug>/explored/
 * or beside the authored ones with an `explored` line, and the notes spanning repositories in shared/. Layout 1 keeps
 * them under notes/, an authored note naming its repositories in its own `repos` line.
 */
const oldNotes = (brain) => {
  const out = []
  for (const slug of list(join(brain, 'repos')).filter((s) => isDir(join(brain, 'repos', s)))) {
    for (const f of list(join(brain, 'repos', slug)).filter((f) => f.endsWith('.md'))) {
      const from = `repos/${slug}/${f}`
      if (f === 'REPO.md') out.push({ from, to: `notes/repos/${slug}/REPO.md`, kind: 'card' })
      else if (parse(read(join(brain, from))).fm.explored) out.push({ from, to: `notes/repos/${slug}/explored/${f}`, kind: 'explored' })
      else out.push({ from, to: `notes/authored/${f}`, kind: 'authored', slug })
    }
    for (const f of list(join(brain, 'repos', slug, 'explored')).filter((f) => f.endsWith('.md'))) {
      out.push({ from: `repos/${slug}/explored/${f}`, to: `notes/repos/${slug}/explored/${f}`, kind: 'explored' })
    }
  }
  for (const f of list(join(brain, 'shared')).filter((f) => f.endsWith('.md'))) out.push({ from: `shared/${f}`, to: `notes/authored/${f}`, kind: 'authored', slug: null })
  return out
}

/** Each file left under repos/ or shared/ once its notes are moved, other than a `.gitkeep`. */
const otherFiles = (brain) => {
  const walk = (rel) => list(join(brain, rel)).flatMap((e) => (isDir(join(brain, rel, e)) ? walk(`${rel}/${e}`) : [`${rel}/${e}`]))
  const moved = new Set(oldNotes(brain).map((m) => m.from))
  return ['repos', 'shared'].flatMap(walk).filter((p) => !p.endsWith('/.gitkeep') && !moved.has(p))
}

const notesFolder = {
  name: 'notes folder',
  plan: (brain) => {
    const moves = oldNotes(brain)
    if (!moves.length) {
      const others = otherFiles(brain)
      if (others.length) return others.map((p) => `needs: ${p} · not a note: ask the user where it goes, move it out, then run this again`)
      return ['repos', 'shared'].filter((d) => isDir(join(brain, d))).map((d) => `delete ${d}/, which holds no note`)
    }
    // One name, one note, across the whole brain: two notes of one name would land on one path, or break [[links]].
    const owners = new Map()
    const note = (name, path) => owners.set(name, [...(owners.get(name) ?? []), path])
    for (const m of moves) if (m.kind !== 'card') note(nameOf(m.to.split('/').at(-1)), m.from)
    for (const f of list(join(brain, 'notes', 'authored')).filter((f) => f.endsWith('.md'))) note(nameOf(f), `notes/authored/${f}`)
    for (const s of list(join(brain, 'notes', 'repos'))) for (const f of list(join(brain, 'notes', 'repos', s, 'explored'))) note(nameOf(f), `notes/repos/${s}/explored/${f}`)
    const clashes = [...owners].filter(([, paths]) => paths.length > 1)
    if (clashes.length) return clashes.map(([name, paths]) => `needs: ${paths.join(', ')} · both are named ${name}: rename one, and every [[link]] to it, before the move`)
    return moves.map((m) => `move ${m.from} to ${m.to}${m.kind === 'authored' && m.slug ? `, adding repos: [${m.slug}]` : ''}`)
  },
  run: (brain) => {
    for (const m of oldNotes(brain)) {
      move(brain, m.from, m.to)
      if (m.kind === 'authored' && m.slug) {
        const text = read(join(brain, m.to))
        if (!hasKey(text, 'repos')) writeFileSync(join(brain, m.to), setLine(text, 'repos', `[${m.slug}]`, ['layer', 'type', 'description']))
      }
    }
    if (!otherFiles(brain).length) for (const d of ['repos', 'shared']) if (isDir(join(brain, d))) rmSync(join(brain, d), { recursive: true })
    for (const d of ['notes/authored', 'notes/repos']) {
      mkdirSync(join(brain, d), { recursive: true })
      if (!list(join(brain, d)).length) writeFileSync(join(brain, d, '.gitkeep'), '')
    }
  },
}

/** A layout-0 path's place in layout 1. */
const newPathOf = (path) => {
  const p = path.split('/')
  if (p[0] === 'shared') return { to: `notes/authored/${p[1]}`, slug: null }
  if (p[2] === 'explored') return { to: `notes/repos/${p[1]}/explored/${p[3]}`, slug: null }
  if (p[2] === 'REPO.md') return { to: `notes/repos/${p[1]}/REPO.md`, slug: null }
  return { to: `notes/authored/${p[2]}`, slug: p[1] }
}

const draftsDir = (brain) => [join(brain, '.brain', 'drafts'), join(brain, '.sdd', 'drafts')].find(isDir)

const oldDrafts = (brain) => {
  const dir = draftsDir(brain)
  return list(dir).filter((f) => f.endsWith('.md')).flatMap((f) => {
    const target = String(parse(read(join(dir, f))).fm.target ?? '')
    return isOldPath(target) ? [{ file: join(dir, f), name: f, target, ...newPathOf(target) }] : []
  })
}

const drafts = {
  name: 'drafts',
  plan: (brain) => oldDrafts(brain).map((d) => `retarget draft ${d.name} from ${d.target} to ${d.to}`),
  run: (brain) => {
    for (const d of oldDrafts(brain)) {
      let text = setLine(read(d.file), 'target', d.to)
      const { fm } = parse(text)
      if (d.slug && fm.action !== 'delete' && !hasKey(text, 'repos')) text = setLine(text, 'repos', `[${d.slug}]`, ['layer', 'type', 'description'])
      writeFileSync(d.file, text)
    }
  },
}

/**
 * Layout 0 allowed the types `gotcha` and `topic`, and notes with no layer. A gotcha becomes a how-to, and an explored
 * note, a feature or a contract takes the layer FORMAT.md fixes for it; a topic, an unknown type and any other missing
 * layer need judgment.
 */
const typeChanges = (brain) => {
  const { notes, drafts: ds } = loadBrain(brain)
  return [...notes, ...ds].filter((n) => n.draft !== 'delete').flatMap((n) => {
    const set = []
    const needs = []
    const type = n.type === 'gotcha' ? 'how-to' : n.type
    if (type !== n.type) set.push(['type', type])
    if (type === 'topic') needs.push('type topic: delete it, folding into the note it bears on each fact no linked note states')
    else if (!TYPES.has(type)) needs.push(`type ${type || 'missing'}: pick one of ${[...TYPES].join(', ')}, by FORMAT.md`)
    if (!LAYERS.has(n.layer) && type !== 'topic') {
      const fixed = n.explored || type === 'feature' ? 'business' : type === 'contract' ? 'application' : null
      if (fixed) set.push(['layer', fixed])
      else needs.push(`layer ${n.layer || 'missing'}: business or application, by FORMAT.md's Layers`)
    }
    return set.length || needs.length ? [{ path: n.path, set, needs }] : []
  })
}

const noteTypes = {
  name: 'note types',
  plan: (brain) => {
    if (notesFolder.plan(brain).length || (isDir(join(brain, '.sdd')) && !isDir(join(brain, '.brain')))) return ['follows once the steps above have run']
    return typeChanges(brain).flatMap((c) => [
      ...(c.set.length ? [`set ${c.set.map(([k, v]) => `${k}: ${v}`).join(', ')} in ${c.path}`] : []),
      ...c.needs.map((why) => `needs: ${c.path} · ${why}`),
    ])
  },
  run: (brain) => {
    for (const c of typeChanges(brain)) {
      if (!c.set.length) continue
      let text = read(join(brain, c.path))
      for (const [k, v] of c.set) text = setLine(text, k, v, k === 'layer' ? ['type'] : ['description'])
      writeFileSync(join(brain, c.path), text)
    }
  },
}

const STEPS = [brainFolder, notesFolder, drafts, noteTypes]

/** Writes BRAIN.md's layout line. */
const stamp = (brain) => writeFileSync(join(brain, 'BRAIN.md'), setLine(read(join(brain, 'BRAIN.md')), 'layout', String(LAYOUT)))

// ---- Command line

const main = (argv) => {
  const dry = argv.includes('--dry-run')
  const arg = argv.find((a) => !a.startsWith('--'))
  if (!arg) return fail('Usage: node migrate.mjs <brain> [--dry-run]')
  const brain = resolve(arg)
  if (!existsSync(join(brain, 'BRAIN.md'))) return fail(`${brain} holds no BRAIN.md`)
  const shared = sharedLayoutOf(brain)
  if (shared > LAYOUT) return fail(`${brain.replace(/\\/g, '/')}: this brain's layout is ${shared}, the plugin's is ${LAYOUT}: update the plugin`)

  const out = []
  let needs = 0
  for (const step of STEPS) {
    const plan = step.plan(brain)
    if (!plan.length) continue
    const blocked = plan.filter((l) => l.startsWith('needs: '))
    // A step whose own plan needs judgment before it can run waits for it; a step after it waits too.
    const waits = blocked.length && step !== noteTypes && step !== brainFolder
    if (dry || waits) {
      out.push(`${step.name}:`, ...plan.map((l) => `  ${l}`))
      needs += blocked.length
      if (waits) break
      continue
    }
    step.run(brain)
    const left = step.plan(brain).filter((l) => l.startsWith('needs: '))
    out.push(`${step.name}: done${left.length ? `, ${left.length} left for the model` : ''}`, ...left.map((l) => `  ${l}`))
    needs += left.length
  }
  const behind = shared < LAYOUT
  if (!out.length && !behind) {
    console.log('Nothing to move')
    return 0
  }
  if (dry) {
    if (behind) out.push(`layout: write layout ${LAYOUT} into BRAIN.md${out.length ? ' once nothing above is left' : ''}`)
  } else if (needs) out.push(`layout: not written while ${needs} item${needs === 1 ? '' : 's'} above need${needs === 1 ? 's' : ''} the model; settle them, then run this again`)
  else if (behind) {
    stamp(brain)
    out.push(`layout: ${LAYOUT} written into BRAIN.md`)
  }
  console.log(out.join('\n'))
  return 0
}

function fail(message) {
  console.error(message)
  return 1
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2))
