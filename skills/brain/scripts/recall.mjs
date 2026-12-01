#!/usr/bin/env node
// Lists the brain's notes a piece of work needs, by the brain's RECALL.md, so recall reads a short ranked list
// instead of every description. It filters by repository, layer and type, ranks the rest by BM25 against the
// query (over each note's name, aliases, avoid words, description and body), and always lists every contract on those
// repositories, since a contract must never be ranked out. Several --query phrasings are each ranked, then fused
// by reciprocal rank. A superseded decision gives way to the decision that replaced it.
// Drafts in .local/drafts/ are listed beside the notes, marked as drafts. A term note is ranked by each pairing's word and avoided words too;
// with --repo its line shows that repository's pairing, and a query word that is the pairing word of two terms prints a `homonym:` line.
// Run: node recall.mjs <brain> [--repo <slug>]... [--layer business|application] [--type <type>]...
//                              [--query "<words>"]... [--top <n>]
//      node recall.mjs <brain> --legacy   (lists the notes FORMAT.md's types and layers do not yet describe, each authored business
//                                          concept, each explored one with an avoid line, and each explored note sourced from a glossary or an ADR)
// The ranking is shared/note-ranking.mjs's rank, which build's sdd imports too; importing this file runs nothing.
import { readFileSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { layoutProblem } from '../../../shared/brain-paths.mjs'
import { TYPES, LAYERS, STORES_LAYER, cardOf, layerOf, loadBrain, parse } from '../../../shared/brain-notes.mjs'
import { RecallError, checkOptions, rank } from '../../../shared/note-ranking.mjs'

const USAGE = 'Usage: node recall.mjs <brain> [--repo <slug>]... [--layer business|application] [--type <type>]... [--query "<words>"]... [--top <n>] | --legacy'

// ---- The command line

// Whether an explored note's `Sources:` line names a GLOSSARY.md, a GLOSSARY-MAP.md or a file under docs/adr/.
const namesGlossaryOrAdr = (body) =>
  body.split('\n').some((l) => /^Sources:/.test(l.trim()) && /(?:^|[\s`/])GLOSSARY(?:-MAP)?\.md\b|docs\/adr\//.test(l))

function main(argv) {
  const opts = { repos: [], types: [], layer: null, queries: [], top: 15, legacy: false }
  let brain = null
  const fail = (message) => {
    console.error(`recall: ${message}`)
    console.error(USAGE)
    process.exit(2)
  }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    const value = () => {
      if (i + 1 >= argv.length) fail(`${a} needs a value`)
      return argv[++i]
    }
    if (a === '--repo') opts.repos.push(value())
    else if (a === '--type') opts.types.push(value())
    else if (a === '--layer') opts.layer = value()
    else if (a === '--query') opts.queries.push(value())
    else if (a === '--top') opts.top = Number(value())
    else if (a === '--legacy') opts.legacy = true
    else if (a.startsWith('--')) fail(`unknown option ${a}`)
    else if (!brain) brain = resolve(a)
    else fail(`unexpected argument ${a}`)
  }
  if (!brain) fail('name the brain folder')
  if (!existsSync(join(brain, 'BRAIN.md'))) fail(`${brain} holds no BRAIN.md`)
  const problem = layoutProblem(brain)
  if (problem) {
    console.error(problem)
    process.exit(1)
  }
  try {
    checkOptions(opts)

    // ---- Legacy: the notes to migrate by ABSORB.md's **Note types**

    if (opts.legacy) {
      const found = loadBrain(brain).notes.flatMap((n) => {
        const why = []
        if (!TYPES.has(n.type)) why.push(`type ${n.type || 'missing'}`)
        // Only a decision and a how-to store a layer: a note of any other type has it worked out.
        if (!LAYERS.has(n.layer)) why.push(`layer ${n.layer || 'missing'}`)
        // An explored concept is business by FORMAT.md; one with an avoid line is an old term all the same.
        if (n.type === 'concept' && n.fm.layer === 'business' && (!n.explored || n.avoid.length)) why.push('business concept')
        // A stored line equal to the worked-out layer repeats the type; migration drops it.
        if (TYPES.has(n.type) && !STORES_LAYER.has(n.type) && n.fm.layer === layerOf(n.type, n.explored, '')) why.push('layer line repeats its type')
        if (n.explored && namesGlossaryOrAdr(n.body)) why.push('sources name a glossary or an ADR')
        return why.length ? [`${n.path} · ${why.join(', ')}`] : []
      })
      console.log(found.length ? found.join('\n') : 'legacy: none')
      process.exit(0)
    }

    const { slugs, contracts, all, shown, queryCount, homonyms } = rank(brain, opts)

    // ---- Output

    // With --repo, a term's line shows that repository's words: `api: Customer (narrower)`, a context after the slug.
    const pairedLine = (n) => {
      const mine = n.pairings.filter((p) => opts.repos.includes(p.repo))
      return opts.repos.length && mine.length ? ` · ${mine.map((p) => `${p.repo}${p.context ? ` · ${p.context}` : ''}: ${p.word} (${p.degree})`).join('; ')}` : ''
    }
    const line = (n) => {
      const where = n.draft ? `${n.path} · draft ${n.draft} → ${n.target}` : n.path
      const kind = n.explored ? ' · explored' : ''
      return `  ${where} · ${n.type || 'type ?'} · ${n.layer || 'layer ?'}${kind}${pairedLine(n)} · ${n.description}`
    }
    const out = [`brain: ${brain.replace(/\\/g, '/')}`]
    if (!opts.repos.length) {
      out.push('cards:')
      for (const s of slugs) {
        const { body } = parse(readFileSync(join(brain, cardOf(brain, s)), 'utf8'))
        const summary = body.split('\n').find((l) => l.trim()) ?? ''
        out.push(`  ${s} · ${summary.length > 200 ? `${summary.slice(0, 200)}…` : summary}`)
      }
    }
    out.push(`contracts${opts.repos.length ? ` on ${opts.repos.join(', ')}` : ''}:`)
    out.push(...(contracts.length ? contracts.map((n) => `  ${n.path} · repos ${n.repos.join(', ')} · ${n.description}`) : ['  none']))
    out.push(...homonyms.map((h) => `homonym: ${h.word} → ${h.terms.map((t) => `${t.name} (${t.repos.join('/')})`).join(', ')}`))
    const scope = [opts.layer, ...opts.types].filter(Boolean).join(', ')
    const fusedFrom = queryCount > 1 ? `, fused from ${queryCount} queries` : ''
    out.push(`notes${scope ? ` (${scope})` : ''}: ${shown.length} of ${all.length}${queryCount ? ` matching${fusedFrom}, best first` : ''}`)
    out.push(...shown.map(({ n, replaces }) => line(n) + (replaces.length ? ` · supersedes ${replaces.join(', ')}` : '')))
    if (shown.length < all.length) out.push(`  … ${all.length - shown.length} more: run again with --top ${opts.top * 2}`)
    console.log(out.join('\n'))
  } catch (e) {
    if (e instanceof RecallError) fail(e.message)
    throw e
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2))
