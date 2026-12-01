// Ranks a brain's notes for a piece of work, by the brain's RECALL.md: filters by repository, layer and type, ranks the rest by BM25
// against each query, fuses several queries by reciprocal rank, and always keeps every contract on the repositories.
// The brain skill's recall.mjs prints what rank returns; build's sdd ranks the domain notes of a brief with it.
import { TYPES, LAYERS, loadBrain } from './brain-notes.mjs'

// The error rank throws for options it cannot rank by; the command line prints it and exits 2.
export class RecallError extends Error {}

export const checkOptions = (opts) => {
  if (opts.layer && !LAYERS.has(opts.layer)) throw new RecallError(`--layer takes business or application, not ${opts.layer}`)
  for (const t of opts.types) if (!TYPES.has(t)) throw new RecallError(`--type takes ${[...TYPES].join(', ')}, not ${t}`)
  if (!(opts.top > 0)) throw new RecallError('--top takes a positive number')
}

// ---- Ranking: BM25 over the name, the description (weighted three times) and the body

const STOP = new Set('a an and are as at be by for from has have in is it its of on or that the this to was when with which who will not no but if then than so do does into can'.split(' '))
const stem = (w) =>
  w.length > 4 && w.endsWith('ies') ? `${w.slice(0, -3)}y`
  : w.length > 5 && w.endsWith('ing') ? w.slice(0, -3)
  : w.length > 4 && w.endsWith('ed') ? w.slice(0, -2)
  : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1)
  : w
const terms = (text) =>
  (text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map(stem)
const byPath = (x, y) => x.n.path.localeCompare(y.n.path)

// Ranks the brain's notes and drafts for the options (repos, types, layer, queries, top), as the command line does.
// Returns { slugs, contracts, all, shown, queryCount }: `all` is every note listed, best first, each as { n, replaces },
// `shown` its first `top` when there is a query, and `contracts` every contract on the repositories.
export function rank(brainPath, options = {}) {
  const opts = { repos: [], types: [], layer: null, queries: [], top: 15, ...options }
  checkOptions(opts)
  const { slugs, notes, drafts } = loadBrain(brainPath)

  // ---- Filtering

  // A term bears on the repositories its pairings name, whatever its `repos` line says.
  const reposOf = (n) => (n.type === 'term' && n.pairings.length ? n.pairings.map((p) => p.repo) : n.repos)
  const inRepos = (n) => !opts.repos.length || reposOf(n).some((r) => opts.repos.includes(r))
  const contracts = notes.filter((n) => n.type === 'contract' && !n.superseded && inRepos(n))
  // Only a decision or a how-to can lack a layer, since every other type has it worked out; one without it is kept under either layer.
  const fits = (n) =>
    n.type !== 'contract' && inRepos(n)
    && (!opts.layer || n.layer === opts.layer || !LAYERS.has(n.layer))
    && (!opts.types.length || opts.types.includes(n.type))
  const pool = [...notes, ...drafts].filter(fits)

  const queries = opts.queries.map((q) => {
    const words = [...new Set(terms(q))]
    if (!words.length) throw new RecallError(`--query "${q}" holds no word to search by`)
    return words
  })
  let ranked = pool.map((n) => ({ n, score: 0 })).sort(byPath)
  if (queries.length) {
    // The aliases name the note's subject in other words, and a term's avoid line the words people use for it
    // instead, as do its pairings' words, so all weigh as much as its description.
    const docs = pool.map((n) => {
      const words = [...terms(n.name.replace(/-/g, ' ')), ...Array(3).fill(terms([n.description, ...n.aliases, ...n.avoid, ...n.pairings.flatMap((p) => [p.word, ...p.avoid])].join(' '))).flat(), ...terms(n.body)]
      const tf = new Map()
      for (const w of words) tf.set(w, (tf.get(w) ?? 0) + 1)
      return { tf, len: words.length }
    })
    const avg = docs.reduce((s, d) => s + d.len, 0) / (docs.length || 1)
    const k1 = 1.2
    const b = 0.75
    const bm25 = (query) => {
      const df = new Map(query.map((q) => [q, docs.filter((d) => d.tf.has(q)).length]))
      return pool.map((n, i) => {
        const { tf, len } = docs[i]
        const score = query.reduce((s, q) => {
          const f = tf.get(q) ?? 0
          if (!f) return s
          const idf = Math.log(1 + (docs.length - df.get(q) + 0.5) / (df.get(q) + 0.5))
          return s + (idf * f * (k1 + 1)) / (f + k1 * (1 - b + (b * len) / avg))
        }, 0)
        return { n, score }
      }).filter((r) => r.score > 0).sort((x, y) => y.score - x.score || byPath(x, y))
    }
    const lists = queries.map(bm25)
    if (lists.length === 1) ranked = lists[0]
    else {
      // Reciprocal rank fusion, k = 60: a note's score is the sum of 1 / (60 + its rank) over the phrasings
      // that match it, so a note every phrasing finds rises, and no phrasing's common words drown the others.
      const fused = new Map()
      for (const list of lists) list.forEach(({ n }, i) => fused.set(n, (fused.get(n) ?? 0) + 1 / (60 + i + 1)))
      ranked = [...fused].map(([n, score]) => ({ n, score })).sort((x, y) => y.score - x.score || byPath(x, y))
    }
  }

  // A superseded decision gives way to the head of its supersededBy chain, listed once, at the best rank either holds.
  const byName = new Map(notes.map((n) => [n.name, n]))
  const current = (n) => {
    const seen = new Set()
    while (n.superseded && n.supersededBy && byName.has(n.supersededBy) && !seen.has(n.name)) {
      seen.add(n.name)
      n = byName.get(n.supersededBy)
    }
    return n
  }
  const listed = new Map()
  for (const { n } of ranked) {
    const head = n.draft ? n : current(n)
    if (head.superseded && !head.draft) continue
    if (!listed.has(head.path)) listed.set(head.path, { n: head, replaces: [] })
    if (head !== n) listed.get(head.path).replaces.push(n.name)
  }
  const all = [...listed.values()]
  const shown = queries.length ? all.slice(0, opts.top) : all
  return { slugs, contracts, all, shown, queryCount: queries.length, homonyms: homonymsOf(notes, opts.queries) }
}

// The words of the queries that are, ignoring case, the pairing word of two or more terms, each as
// { word, terms: [{ name, repos }] }: the terms of the whole brain, whatever repositories the query names.
function homonymsOf(notes, queries) {
  const words = [...new Set(queries.flatMap((q) => q.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []))]
  const termNotes = notes.filter((n) => n.type === 'term')
  return words.flatMap((word) => {
    const named = termNotes
      .map((n) => ({ name: n.name, repos: [...new Set(n.pairings.filter((p) => p.word.toLowerCase() === word).map((p) => p.repo))] }))
      .filter((t) => t.repos.length)
    return named.length > 1 ? [{ word, terms: named }] : []
  })
}
