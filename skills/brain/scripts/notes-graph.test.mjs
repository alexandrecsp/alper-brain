// Run: node --test skills/brain/scripts/notes-graph.test.mjs
// Runs brain.html's Notes graph block in Node (page-blocks.support.mjs) over a brain's data, and reads the nodes and edges it builds.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { graphOf } from './page-blocks.support.mjs'

// toData's shape for two notes linking each other, one of them linking a note nobody wrote.
const note = (id, links, repos, shared, relations = []) => ({ id, type: 'concept', description: '', links, relations, repos, shared, draft: null })
const DATA = {
  name: 'team', specs: [], repos: [], timeline: { commits: [] }, ghosts: ['unwritten'],
  notes: [note('billing', ['invoice', 'unwritten'], ['api'], false), note('invoice', ['billing'], ['api', 'web'], true)],
}

test('the graph has one node per note and one per ghost', () => {
  const { nodes } = graphOf(DATA)
  assert.deepEqual(nodes.map((d) => [d.id, d.kind]), [['billing', 'note'], ['invoice', 'note'], ['unwritten', 'ghost']])
})

test('two notes linking each other are joined by one edge', () => {
  const { links } = graphOf(DATA)
  assert.deepEqual(links.map((l) => [l.source.id, l.target.id]), [['billing', 'invoice'], ['billing', 'unwritten']])
})

test('the graph is laid out by the free layout, given every node and link', () => {
  const { laidOut } = graphOf(DATA)
  assert.deepEqual(laidOut, [{ layout: 'free', nodes: ['billing', 'invoice', 'unwritten'], links: 2 }])
})

// billing issues invoices and links a note nobody wrote; invoice links back to billing.
const RELATED = {
  ...DATA,
  notes: [note('billing', ['invoice', 'unwritten'], ['api'], false, [{ verb: 'issues', target: 'invoice' }]), note('invoice', ['billing'], ['api', 'web'], true)],
}
const edgeOf = (links, a, b) => links.filter((l) => [l.source.id, l.target.id].sort().join('|') === [a, b].sort().join('|'))

test('an edge built from a relation carries its verb', () => {
  const { links } = graphOf(RELATED)
  assert.deepEqual(edgeOf(links, 'billing', 'invoice').map((l) => l.verbs), [[{ from: 'billing', verb: 'issues' }]])
})

test('an edge from a plain link carries no verb', () => {
  const { links } = graphOf(RELATED)
  assert.deepEqual(edgeOf(links, 'billing', 'unwritten').map((l) => l.verbs), [[]])
})

test('a relation and a plain link between two notes make one edge', () => {
  const { links } = graphOf(RELATED)
  assert.deepEqual(edgeOf(links, 'billing', 'invoice').map((l) => l.verbs.length), [1])
})

test('a verb shows while a node of its edge is hovered, and goes when the pointer leaves', () => {
  const graph = graphOf(RELATED), seen = [graph.verbs()]
  graph.hover('billing'); seen.push(graph.verbs())
  graph.leave(); seen.push(graph.verbs())
  assert.deepEqual(seen, [[], ['billing issues invoice'], []])
})

test('a verb shows while a node of its edge is selected', () => {
  const graph = graphOf(RELATED)
  graph.select('invoice')
  assert.deepEqual(graph.verbs(), ['billing issues invoice'])
})

test('a verb of an edge away from the focused node stays hidden', () => {
  const graph = graphOf(RELATED)
  graph.hover('unwritten')
  assert.deepEqual(graph.verbs(), [])
})

// invoice is a domain term; billing links it, and a note nobody wrote.
const term = (id, links = []) => ({ ...note(id, links, [], true), type: 'term' })
const TERMED = { ...DATA, notes: [note('billing', ['invoice', 'unwritten'], ['api'], false), term('invoice', ['billing'])] }

test('a brain holding a term opens in the ring, over every node and link', () => {
  const { laidOut } = graphOf(TERMED)
  assert.deepEqual(laidOut, [{ layout: 'ring', nodes: ['billing', 'invoice', 'unwritten'], links: 2 }])
})

test('the switch moves the graph from the ring to the free layout and back', () => {
  const graph = graphOf(TERMED)
  graph.pick('free'); graph.pick('ring')
  assert.deepEqual(graph.laidOut.map((built) => built.layout), ['ring', 'free', 'ring'])
})

test('the layout a person picked is the one the next visit opens in', () => {
  const first = graphOf(TERMED)
  first.pick('free')
  const next = graphOf(TERMED, { kept: first.kept })
  assert.deepEqual(next.laidOut.map((built) => built.layout), ['free'])
})

// four terms in a chain: a-b, b-c, c-d. Ring order is b, c, d, a, each linked pair side by side, so the four slots are
// the top, the right, the bottom and the left of a ring of radius 260.
const CHAIN = { ...DATA, ghosts: [], notes: [term('a', ['b']), term('b', ['c']), term('c', ['d']), term('d')] }
const pinOf = (nodes, id) => { const n = nodes.find((d) => d.id === id); return [Math.round(n.fx), Math.round(n.fy)] }

test('terms are pinned at even angles around the ring, related ones side by side', () => {
  const { nodes } = graphOf(CHAIN)
  assert.deepEqual(['b', 'c', 'd', 'a'].map((id) => pinOf(nodes, id)), [[0, -260], [260, 0], [0, 260], [-260, 0]])
})

test('a term stays pinned when a pointer drags it', () => {
  const graph = graphOf(CHAIN)
  graph.drag('b', 5, 5)
  assert.deepEqual(pinOf(graph.nodes, 'b'), [0, -260])
})

// a chain from the term t: n1 is one hop from it, n2 two, n3 three, n4 four; lone has no path to a term.
const LADDER = { ...DATA, ghosts: [], notes: [term('t'), note('n1', ['t'], ['api'], false), note('n2', ['n1'], ['api'], false), note('n3', ['n2'], ['api'], false), note('n4', ['n3'], ['api'], false), note('lone', [], ['api'], false)] }

test('each note is pulled toward the radius of its band: one spacing further in per hop, three or more alike, no path at the centre', () => {
  const graph = graphOf(LADDER)
  assert.deepEqual(['n1', 'n2', 'n3', 'n4', 'lone'].map((id) => graph.radiusOf(id)), [190, 120, 50, 50, 0])
})

test('a note leans toward the point of its band under the term it reaches', () => {
  const graph = graphOf(LADDER)
  assert.deepEqual(graph.leanOf('n1').map(Math.round), [0, -190])
})

// the same, with a plain note shared by two repositories: a term draws no dot, so only a plain shared note proves the grey
const SHARED = { ...TERMED, notes: [...TERMED.notes, note('lodger', ['invoice'], ['api', 'web'], true)] }

test('in the ring a note is filled by its repository, a shared one and a ghost grey', () => {
  const graph = graphOf(SHARED)
  assert.deepEqual(graph.fills(), { billing: 'repo-api', lodger: 'var(--muted)', unwritten: 'var(--muted)' })
})

test('in the ring the Type switch fills a note by its type', () => {
  const graph = graphOf(SHARED)
  graph.colourBy('type')
  assert.deepEqual(graph.fills(), { billing: 'type-0', lodger: 'type-0', unwritten: 'var(--muted)' })
})

// the dashed ring (3 2) a draft note is drawn with
const draftRings = (shapes) => shapes.filter((s) => s.tag === 'circle' && s.calls.some(([m, a]) => m === 'attr' && a[0] === 'stroke-dasharray' && a[1] === '3 2')).length

test('in the ring a draft note keeps its dashed ring, and a shared note has none', () => {
  const DRAFTED = { ...TERMED, notes: [{ ...TERMED.notes[0], draft: { target: 'x' } }, TERMED.notes[1]] }
  const graph = graphOf(DRAFTED)
  assert.deepEqual([graph.marksOf('billing'), graph.marksOf('invoice')].map(draftRings), [1, 0])
})

// the four chained terms with a note linking the first: three links join two terms, one joins a term and a note.
const CHORDED = { ...CHAIN, notes: [...CHAIN.notes, note('n', ['a'], ['api'], false)] }
const pair = (ends) => ends.join('-')

test('a link between two terms is drawn as a chord, and a link to a note is not', () => {
  const graph = graphOf(CHORDED)
  assert.deepEqual(graph.chords().map((c) => pair(c.ends)), ['a-b', 'b-c', 'c-d'])
})

// the numbers of a path, rounded: its points and controls, in order
const numbers = (path) => path.match(/-?[\d.]+(?:e-?\d+)?/g).map((n) => Math.round(+n))

test('a chord curves from one term to the other, bowed toward the middle of the ring', () => {
  const graph = graphOf(CHORDED)
  assert.deepEqual(numbers(graph.chords().find((c) => pair(c.ends) === 'b-c').path), [0, -260, 39, -39, 260, 0])
})

test('the ring draws a term-to-term link as a chord, not as a line', () => {
  const graph = graphOf(CHORDED)
  assert.deepEqual(graph.lines().map(pair), ['n-a'])
})

test('the free layout draws a term-to-term link as a line, with no chord', () => {
  const graph = graphOf(CHORDED)
  graph.pick('free')
  assert.deepEqual([graph.chords().length, graph.lines().map(pair)], [0, ['a-b', 'b-c', 'c-d', 'n-a']])
})

test('each band has a guide circle labelled with the band and its count of notes', () => {
  const graph = graphOf(LADDER)
  assert.deepEqual(graph.guides().map(([label]) => label), ['1 hop · 1', '2 hops · 1', '3+ hops · 2', 'no path · 1'])
})

test('a guide circle is drawn at the radius of its band', () => {
  const graph = graphOf(LADDER)
  assert.deepEqual(graph.guides().slice(0, 3).map(([, radius]) => radius), [190, 120, 50])
})

test('a ghost in a band is not counted as a note', () => {
  const GHOSTED = { ...LADDER, ghosts: ['g'], notes: LADDER.notes.map((n) => (n.id === 'n1' ? { ...n, links: ['t', 'g'] } : n)) }
  assert.deepEqual(graphOf(GHOSTED).guides().map(([label]) => label), ['1 hop · 1', '2 hops · 1', '3+ hops · 2', 'no path · 1'])
})

test('the legend counts the notes in each band', () => {
  const graph = graphOf(LADDER)
  assert.deepEqual(graph.legendBands(), { 1: 1, 2: 1, 3: 2, 0: 1 })
})

test('the ring adds Ring radius and Band spacing to the Forces panel', () => {
  assert.deepEqual(graphOf(LADDER).sliders(), [['ring', 'Ring radius'], ['band', 'Band spacing']])
})

test('the Ring radius slider moves the pinned terms out to the new ring', () => {
  const graph = graphOf(LADDER)
  graph.slide('ring', 300)
  assert.deepEqual(pinOf(graph.nodes, 't'), [0, -300])
})

test('the Ring radius slider moves the bands and their guide circles with the ring', () => {
  const graph = graphOf(LADDER)
  graph.slide('ring', 300)
  assert.deepEqual([graph.radiusOf('n1'), graph.guides().slice(0, 3).map(([, radius]) => radius)], [230, [230, 160, 90]])
})

test('the Band spacing slider moves the bands and their guide circles', () => {
  const graph = graphOf(LADDER)
  graph.slide('band', 100)
  assert.deepEqual([graph.radiusOf('n1'), graph.radiusOf('n2'), graph.guides().slice(0, 2).map(([, radius]) => radius)], [160, 60, [160, 60]])
})

test('the next visit opens with the ring and band values the last one left', () => {
  const first = graphOf(LADDER)
  first.slide('ring', 300); first.slide('band', 100)
  const next = graphOf(LADDER, { kept: first.kept })
  assert.deepEqual([next.radiusOf('n1'), next.radiusOf('n2')], [200, 100])
})

test('the free layout draws no guide circle, no band in the legend and no ring slider', () => {
  const graph = graphOf(LADDER)
  graph.pick('free')
  assert.deepEqual([graph.guides(), graph.legendBands(), graph.sliders()], [[], {}, []])
})

test('picking the ring again brings the ring sliders back', () => {
  const graph = graphOf(LADDER)
  graph.pick('free'); graph.pick('ring')
  assert.deepEqual(graph.sliders().map(([key]) => key), ['ring', 'band'])
})

// the shapes a node is drawn with, apart from its tooltip, by tag
const bodiesOf = (shapes) => shapes.map((s) => s.tag).filter((tag) => tag !== 'title')

test('in the ring a term is drawn as rounded squares, and a note as circles', () => {
  const graph = graphOf(TERMED)
  assert.deepEqual([graph.marksOf('invoice'), graph.marksOf('billing')].map(bodiesOf), [['rect', 'rect'], ['circle', 'circle']])
})

test('in the ring a term is tinted by the accent', () => {
  const tinted = graphOf(TERMED).marksOf('invoice').filter((s) => s.calls.some(([m, a]) => m === 'style' && a[0] === 'fill' && a[1].includes('var(--accent)')))
  assert.equal(tinted.length, 1)
})

test('in the ring a term is drawn under a class of its own, not the theme dot of the page', () => {
  const classes = graphOf(TERMED).marksOf('invoice').flatMap((s) => s.calls.filter(([m, a]) => m === 'attr' && a[0] === 'class').map(([, a]) => a[1]))
  assert.equal(classes.includes('tdot'), false)
})

test('the free layout draws a term as a circle, as it does a note', () => {
  const graph = graphOf(TERMED)
  graph.pick('free')
  assert.deepEqual(bodiesOf(graph.marksOf('invoice')), ['circle', 'circle'])
})

test('the ring labels every term outside the ring, and the free layout leaves a term to the label rules', () => {
  const graph = graphOf(CHAIN), ring = graph.termLabels()
  graph.pick('free')
  assert.deepEqual([ring, graph.termLabels()], [['a', 'b', 'c', 'd'], []])
})

// the term hub issues p and owns q, both terms too; far is a note linked to nothing.
const HUB = { ...DATA, ghosts: [], notes: [{ ...term('hub', ['p', 'q']), relations: [{ verb: 'issues', target: 'p' }, { verb: 'owns', target: 'q' }] }, term('p'), term('q'), note('far', [], ['api'], false)] }

test('a click on a term in the ring selects it, to open the details panel', () => {
  const graph = graphOf(HUB)
  graph.click('hub')
  assert.deepEqual(graph.selections(), [['note', 'hub']])
})

test('a click on empty space clears the selection, to close the details panel', () => {
  const graph = graphOf(HUB)
  graph.clickAway()
  assert.deepEqual(graph.selections(), [[null]])
})

const spot = (nodes, id) => { const n = nodes.find((d) => d.id === id); return [n.x, n.y] }
const apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
// the far end of each verb of the hub's two edges, by the text written along it
const FAR = { 'hub issues p': 'p', 'hub owns q': 'q' }

test('a verb label of a hovered term sits nearer the far end of its edge than the term', () => {
  const graph = graphOf(HUB)
  graph.hover('hub')
  const nearer = graph.verbSpots().map(({ text, at }) => apart(at, spot(graph.nodes, FAR[text])) < apart(at, spot(graph.nodes, 'hub')))
  assert.deepEqual(nearer, [true, true])
})

test('the same edge hovered from its other end writes its verb away from that end', () => {
  const graph = graphOf(HUB)
  graph.hover('p')
  const [{ at }] = graph.verbSpots()
  assert.ok(apart(at, spot(graph.nodes, 'hub')) < apart(at, spot(graph.nodes, 'p')))
})

test('the verb labels of a hovered term sit apart from each other and clear of the term', () => {
  const graph = graphOf(HUB)
  graph.hover('hub')
  const [first, second] = graph.verbSpots().map(({ at }) => at), hub = graph.nodes.find((d) => d.id === 'hub')
  assert.deepEqual([apart(first, second) > 0, apart(first, spot(graph.nodes, 'hub')) > hub.r, apart(second, spot(graph.nodes, 'hub')) > hub.r], [true, true, true])
})

test('hovering a term in the ring fades the nodes that are not its neighbours', () => {
  const graph = graphOf(HUB)
  graph.hover('hub')
  assert.deepEqual(graph.opacities(), { hub: 1, p: 1, q: 1, far: 0.12 })
})

test('hovering a term in the ring lists its neighbours in the side column', () => {
  const graph = graphOf(HUB)
  graph.hover('hub')
  assert.deepEqual(graph.callouts().sort(), ['p', 'q'])
})
