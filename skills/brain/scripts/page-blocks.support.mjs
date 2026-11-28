// Test support: runs blocks of brain.html in Node over a stand-in for the browser's document. Used by brain-view.test.mjs,
// domain-screen.test.mjs, page-data.test.mjs, notes-graph.test.mjs, note-copies.test.mjs and ring-geometry.test.mjs.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

// The working tree may hold CRLF line endings (git's core.autocrlf); the blocks are read with LF.
const html = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'brain.html'), 'utf8').replace(/\r\n/g, '\n')
export const section = (banner) => new RegExp(String.raw`// =+ ${banner}\n([\s\S]*?)</script>`).exec(html)[1]
export const GitRead = new Function(`${section('GIT READER')}\nreturn GitRead;`)()
export const BrainSource = new Function('GitRead', `${section('BRAIN SOURCE')}\nreturn BrainSource;`)(GitRead)

// The ring geometry block: pure functions over nodes and links, `{ hopsOf, ringOrder, bandRadius }`.
export const RingGeometry = new Function(`${section('RING GEOMETRY')}\nreturn RingGeometry;`)()

// THE PAGE block's parsing: toData turns a brain's files into the page's data (notes, links, ghosts, specs), over the folder source's layout.
const parsing = /\/\/ -+ parsing: a brain's files into App's data -+\n([\s\S]*?\n\}\n)(?=\n\/\/ -+ the brain list)/.exec(section('THE PAGE'))[1]
export const toData = new Function('BrainSource', `${parsing}\nreturn toData;`)(BrainSource)

// What a node's drawing is made of: `marking` takes what the block appends to a node and keeps each shape as { tag, calls: [[method, args]] }.
class Marks { drawn = [] }
const marking = (drawn, shape) => new Proxy(function () {}, {
  get: (o, k) => (k === 'then' || typeof k === 'symbol' ? undefined : (...args) => {
    if (k === 'append') { const made = { tag: args[0], calls: [] }; drawn.push(made); return marking(drawn, made) }
    shape?.calls.push([k, args]); return marking(drawn, shape)
  }),
})

// A stand-in for d3 that takes any call and gives back something that takes any call, apart from what the Notes graph block reads
// back: `rollup` groups as d3's does, `min` and `max` give numbers, `zoomTransform` the unzoomed one, `forceSimulation` keeps the nodes
// and `forceLink` the links the block settles, their ends turned into the nodes as d3's simulation does, `on` keeps each handler the
// block binds, and `data` keeps what the block binds to a selection made by `selectAll(selector)`, under that selector.
const chain = (selector, log, keep = () => true) => new Proxy(function () {}, {
  get: (o, k) => {
    if (k === 'then' || typeof k === 'symbol') return undefined
    // the simulation gives back the nodes it was made over, as d3's does
    if (k === 'nodes') return () => log.nodes
    if (k === 'selectAll') return (s) => chain(s, log)
    if (k === 'data') return (items) => { if (selector) log.drawn.push([selector, items]); return chain(selector, log) }
    if (k === 'on') return (event, handler) => { log.handlers.push([event, handler]); return chain(selector, log) }
    // each node's drawing is run on a Marks, which `d3.select(this)` turns into `marking`
    if (k === 'each') return (draw) => {
      const bound = selector && log.drawn.findLast(([s]) => s === selector.split(' ')[0])
      for (const d of bound ? bound[1].filter(keep) : []) { const marks = new Marks(); log.marks.set(d.id, marks.drawn); draw.call(marks, d) }
      return chain(selector, log)
    }
    // a filtered selection keeps only the bound items the predicate takes, for the `each` that follows
    if (k === 'filter') return (predicate) => chain(selector, log, predicate)
    if (k === 'select') return (s) => chain(selector && `${selector} ${s}`, log)
    // a style or an attribute given as a function of each bound item is worked out and kept, under its selection and name
    if (k === 'style' || k === 'attr' || k === 'text') return (...args) => {
      const [name, value] = k === 'text' ? ['text', args[0]] : args
      const bound = selector && log.drawn.findLast(([s]) => s === selector.split(' ')[0])
      if (typeof value === 'function' && bound) log.applied.set(`${selector}|${name}`, bound[1].map((d, i) => [d, value(d, i)]))
      return chain(selector, log)
    }
    return chain(selector, log)
  },
  apply: () => chain(selector, log),
})

// The Notes graph block (with the free layout and the domain ring it picks between), run as the page loads it: it registers its
// screen on `App`, which here only keeps it. `graphOf(D)` renders that screen over a brain's data and gives the graph the block
// built, `{ nodes, links, laidOut }`: a node is `{ id, kind, cluster, deg }` ('note', 'term' or 'ghost'), a link
// `{ source, target, kind, verbs }` between two nodes, `verbs` the relations of its notes written along it; `laidOut` lists the
// layouts the block built by, each as `{ layout, nodes, links }` (the nodes' ids, the links' count). `graphOf(D, { kept })` runs
// over the preferences a visit before it left in `kept` (the page's localStorage as an object, also on the graph).
// What a person does to the graph:
// - `hover(id)` and `leave()` move the pointer over a node and away; `select(id)` selects a note; `drag(id, x, y)` takes a node.
// - `click(id)` and `clickAway()` click a node and empty space; `selections()` gives what the screen asked the page to select.
// - `pick(layout)` presses the Free | Ring switch, `colourBy('repo' | 'type')` the colouring's, `slide(key, value)` a ring slider.
// What the graph shows now:
// - `verbs()` the text of each verb, `verbSpots()` each verb with the point it is written at.
// - `callouts()` runs the pending animation frame and gives the names listed in the side column; `opacities()` each node's opacity.
// - `radiusOf(id)` and `leanOf(id)` the ring's radial target and the point a node leans to; `fills()` the fill of each node that
//   draws a dot, by id; `marksOf(id)` the shapes drawn on a node.
// - `chords()`, `lines()`, `sliders()`, `legendBands()`, `termLabels()` and `guides()` the ring's chords, plain lines, sliders,
//   legend counts, term names and guide circles.
export const graphOf = (D, { kept = {} } = {}) => {
  const log = { drawn: [], handlers: [], applied: new Map(), marks: new Map() }, settled = { nodes: [], links: [] }, listeners = new Map()
  // the animation frames the block asks for wait here until `callouts()` runs them
  const frames = []
  const d3 = new Proxy(chain(null, log), {
    get: (o, k) => ({
      rollup: (items, reduce, key) => { const by = new Map(); for (const i of items) { const k2 = key(i); by.set(k2, [...(by.get(k2) || []), i]) } return new Map([...by].map(([k2, v]) => [k2, reduce(v)])) },
      min: () => 0, max: () => 0, mean: (items, value) => items.reduce((sum, i) => sum + value(i), 0) / items.length,
      // the unzoomed transform, over a screen 1000 by 700 whose middle is the graph's origin
      zoomTransform: () => ({ k: 1, applyX: (x) => x + 500, applyY: (y) => y + 350, invertY: (y) => y - 350 }),
      forceSimulation: (nodes) => { settled.nodes = nodes; log.nodes = nodes; return chain(null, log) },
      select: (target) => (target instanceof Marks ? marking(target.drawn) : chain(null, log)),
      forceRadial: (radius) => { settled.radius = radius; return chain(null, log) },
      forceX: (x) => { if (typeof x === 'function') settled.leanX = x; return chain(null, log) },
      forceY: (y) => { if (typeof y === 'function') settled.leanY = y; return chain(null, log) },
      forceLink: (links) => {
        const byId = new Map(settled.nodes.map((n) => [n.id, n]))
        for (const l of links) { l.source = byId.get(l.source); l.target = byId.get(l.target) }
        settled.links = links; return chain(null, log)
      },
    }[k] ?? chain(null, log)),
  })
  let screen
  const App = { register: (name, s) => { if (name === 'notes') screen = s } }
  const ForceLayout = new Function(`${section('THE FORCE LAYOUT')}\nreturn ForceLayout;`)()
  const DomainRing = new Function('ForceLayout', 'RingGeometry', `${section('DOMAIN RING LAYOUT')}
return DomainRing;`)(ForceLayout, RingGeometry)
  // each layout the block builds by is recorded as { layout, nodes: ids, links: count } in `laidOut`, then built as it is
  const laidOut = []
  const recorded = (name, layout) => ({ ...layout, build: (dd3, nodes, links, ...rest) => { laidOut.push({ layout: name, nodes: nodes.map((n) => n.id), links: links.length }); return layout.build(dd3, nodes, links, ...rest) } })
  for (const [name, layout] of Object.entries(ForceLayout.layouts)) ForceLayout.layouts[name] = recorded(name, layout)
  DomainRing.layout = recorded('ring', DomainRing.layout)
  const block = /\/\/ Notes graph screen[\s\S]*?\n\}\)\(\);\n/.exec(section('THE SCREENS'))[0]
  // the screen's root keeps one element per selector it is asked for, so what the screen writes to its legend or panels can be read back
  const parts = new Map(), part = (selector) => { if (!parts.has(selector)) parts.set(selector, element()); return parts.get(selector) }
  const page = { createElement: () => { const el = element(); el.clientWidth = 1000; el.clientHeight = 700; el.addEventListener = (type, listener) => listeners.set(type, listener); el.querySelector = part; return el }, querySelector: element }
  new Function('App', 'ForceLayout', 'DomainRing', 'd3', 'document', 'localStorage', 'requestAnimationFrame', 'Theme', block)(
    App, ForceLayout, DomainRing, d3, page, { getItem: (key) => kept[key] ?? null, setItem: (key, value) => { kept[key] = value } }, (frame) => frames.push(frame), { color: (i) => `type-${i}` })
  const selected = []
  const show = (sel) => screen.render(element(), { D, q: '', repo: null, sel, select: (...args) => selected.push(args), repoColor: (slug) => `repo-${slug}` })
  show(null)
  const drawsDot = (id) => log.marks.get(id).some((s) => s.calls.some(([m, a]) => m === 'attr' && a[0] === 'class' && a[1] === 'dot'))
  const bound = (event) => log.handlers.find(([e]) => e === event)[1]
  // what the latest build bound to the selection made by `selectAll(selector)`
  const boundTo = (selector) => log.drawn.findLast(([s]) => s === selector)?.[1]
  // a click on the page's buttons: `dataset` is the data attributes of the button, e.g. { layout: 'ring' }
  const press = (dataset) => listeners.get('click')({ target: { closest: () => ({ dataset }) } })
  return {
    ...settled, laidOut, kept,
    pick: (layout) => press({ layout }),
    // the chords drawn, each `{ ends: [source id, target id], path }`, and the plain lines, each as its two ends' ids
    chords: () => (boundTo('path.np-chord') ?? []).map((l) => ({ ends: [l.source.id, l.target.id], path: log.applied.get('path.np-chord|d').find(([d]) => d === l)[1] })),
    lines: () => (boundTo('line') ?? []).map((l) => [l.source.id, l.target.id]),
    // the ring's sliders in the Forces panel, each as [its key, its label]; a person moves one to a value with `slide(key, value)`
    sliders: () => [...part('.np-ring-forces').innerHTML.matchAll(/<label>([^<]+)<b data-fv="(\w+)"/g)].map(([, label, key]) => [key, label]),
    slide: (key, value) => listeners.get('input')({ target: { dataset: { force: key }, value: String(value) } }),
    // the legend's count of notes in each band, by the band's number
    legendBands: () => Object.fromEntries([...part('.np-legend').innerHTML.matchAll(/data-band="(\d)"[^>]*>.*?<span class="mono faint ml-auto">(\d+)<\/span>/g)].map(([, band, count]) => [band, +count])),
    // the names of the terms the ring labels outside itself
    termLabels: () => (log.applied.get('text.np-term-lbl|text') ?? []).map(([, text]) => text),
    // the guide circles, each as [its label, its radius]
    guides: () => (log.applied.get('text.np-guide-lbl|text') ?? []).map(([d, text], i) => [text, log.applied.get('circle.np-guide|r')[i][1]]),
    // the shapes drawn on a node, as { tag, calls: [[method, args]] }
    marksOf: (id) => log.marks.get(id),
    // the colouring is switched to 'repo' or 'type'; `fills()` gives the fill of each node by its id
    colourBy: (by) => press({ cb: by }),
    // only a node that draws a dot has a fill: a term in the ring draws none
    fills: () => Object.fromEntries(log.applied.get('g .dot|fill').filter(([d]) => drawsDot(d.id)).map(([d, fill]) => [d.id, fill])),
    // the radius a node is pulled to by the radial force
    radiusOf: (id) => settled.radius(settled.nodes.find((n) => n.id === id)),
    // the point on its band's circle a node leans toward
    leanOf: (id) => { const node = settled.nodes.find((n) => n.id === id); return [settled.leanX(node), settled.leanY(node)] },
    hover: (id) => bound('mouseenter')({}, settled.nodes.find((n) => n.id === id)),
    leave: () => bound('mouseleave')(),
    // a pointer takes a node to (x, y) and lets go
    drag: (id, x, y) => { const node = settled.nodes.find((n) => n.id === id); bound('start')({}, node); bound('drag')({ x, y }, node); bound('end')({}, node) },
    select: (id) => show({ kind: 'note', id }),
    // a click on a node, and on empty space; `selections()` gives what the screen asked the page to select, each as the arguments of its `select`
    click: (id) => log.handlers.findLast(([e]) => e === 'click')[1]({ stopPropagation() {} }, settled.nodes.find((n) => n.id === id)),
    clickAway: () => bound('click')(),
    selections: () => selected,
    // the names listed in the side column now, after the frame that places them has run
    callouts: () => { frames.splice(0).forEach((frame) => frame()); return (log.applied.get('g.np-callout text|text') ?? []).map(([, text]) => text) },
    // how opaque each node is drawn now, by id: a node out of focus is faded
    opacities: () => Object.fromEntries(log.applied.get('g|opacity').map(([d, opacity]) => [d.id, opacity])),
    // each verb the graph shows now with the point it is written at, as { text, at: [x, y] }
    verbSpots: () => log.applied.get('text.np-verb|x').map(([v, x], i) => ({ text: v.text, at: [x, log.applied.get('text.np-verb|y')[i][1]] })),
    verbs: () => log.drawn.filter(([selector]) => selector === 'text.np-verb').at(-1)[1].map((v) => v.text),
  }
}

// An element that takes any call and any property, and keeps what is written to innerHTML.
export const element = () => new Proxy({ innerHTML: '', value: '', querySelectorAll: () => [], classList: { add() {}, remove() {}, contains: () => false }, style: { setProperty() {} }, dataset: {} }, {
  get: (o, k) => (k in o ? o[k] : typeof k === 'symbol' ? undefined : () => element()),
  set: (o, k, v) => { o[k] = v; return true },
})

// App over a page of stand-in elements, one per id; `shown` gives the elements by id, `click` the page's click handler,
// `location` the page's location, `Theme` its theme; `marked` gives the markdown back as it is. The draft form in the details panel holds `draft`'s values, by field name. With
// `domain`, { fetch, viaServer, d3 }, the Domain screen's block is loaded as the page loads it, after the force layout.
export const appOf = ({ draft = {}, hash = '#/b/team/overview', domain = null } = {}) => {
  const shown = new Map(), listeners = new Map()
  const form = { querySelector: (selector) => ({ value: draft[selector.slice('[data-'.length, -1)] ?? '' }) }
  const document = {
    getElementById: (id) => { if (!shown.has(id)) shown.set(id, element()); return shown.get(id) },
    addEventListener: (type, listener) => listeners.set(type, listener),
    querySelectorAll: () => [], querySelector: (selector) => (selector === '#insp [data-draft]' ? form : element()), documentElement: element(),
  }
  const window = { addEventListener() {}, dispatchEvent() {}, innerWidth: 1200 }
  const location = { hash }
  const names = ['document', 'window', 'location', 'getComputedStyle', 'localStorage']
  const browser = [document, window, location, () => ({ getPropertyValue: () => '' }), { getItem: () => null, setItem() {} }]
  const Theme = new Function(...names, `${section('THE THEME')}\nreturn Theme;`)(...browser)
  const marked = { parse: (text) => text }
  const App = new Function('Theme', 'BrainSource', 'marked', ...names, `${section('THE BRAIN VIEW')}\nreturn App;`)(Theme, BrainSource, marked, ...browser)
  if (domain) {
    const ForceLayout = new Function(`${section('THE FORCE LAYOUT')}\nreturn ForceLayout;`)()
    new Function('App', 'ForceLayout', 'd3', 'fetch', 'viaServer', section('THE DOMAIN SCREEN'))(App, ForceLayout, domain.d3, domain.fetch, domain.viaServer)
  }
  return { App, Theme, shown, location, click: (button) => listeners.get('click')({ target: { closest: (selector) => (selector.includes('data-draft-save') ? button : null) } }) }
}
