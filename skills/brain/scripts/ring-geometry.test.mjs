// Run: node --test skills/brain/scripts/ring-geometry.test.mjs
// Runs brain.html's ring geometry block in Node (page-blocks.support.mjs): the hops, ring order and band radii the domain ring places notes by.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RingGeometry } from './page-blocks.support.mjs'

const { hopsOf } = RingGeometry
const term = (id) => ({ id, kind: 'term' })
const note = (id) => ({ id, kind: 'note' })
const ghost = (id) => ({ id, kind: 'ghost' })
const link = (source, target) => ({ source, target })

// money and stock are terms; invoice links money, refund links invoice, shipment links both terms, restock links shipment
// and stock; island and the ghost `nobody` have no path to a term.
const NODES = [term('money'), term('stock'), note('invoice'), note('refund'), note('shipment'), note('restock'), note('island'), ghost('nobody')]
const LINKS = [link('invoice', 'money'), link('refund', 'invoice'), link('shipment', 'money'), link('shipment', 'stock'), link('restock', 'shipment'), link('island', 'nobody')]

test('a note linking a term is one hop away, and a note linking that note is two', () => {
  const hops = hopsOf(NODES, LINKS)
  assert.deepEqual([hops.get('invoice').hops, hops.get('refund').hops], [1, 2])
})

test('both notes record the term they reach', () => {
  const hops = hopsOf(NODES, LINKS)
  assert.deepEqual([hops.get('invoice').terms, hops.get('refund').terms], [['money'], ['money']])
})

test('a note reaching two terms at the same distance records both', () => {
  const hops = hopsOf(NODES, LINKS)
  assert.deepEqual([hops.get('shipment').terms, hops.get('restock').terms], [['money', 'stock'], ['money', 'stock']])
})

test('a note with no path to any term has no band', () => {
  const hops = hopsOf(NODES, LINKS)
  assert.deepEqual([hops.has('island'), hops.has('nobody')], [false, false])
})

const { ringOrder } = RingGeometry
// Whether two ids sit side by side around the ring, the last next to the first.
const sideBySide = (order, a, b) => { const gap = Math.abs(order.indexOf(a) - order.indexOf(b)); return gap === 1 || gap === order.length - 1 }
const ids = (terms) => terms.map((t) => t.id)

test('two terms joined by a link sit next to each other in the ring order', () => {
  const terms = ['t1', 't2', 't3', 't4', 't5', 't6'].map(term)
  const order = ids(ringOrder(terms, [link('t1', 't4'), link('t2', 't5'), link('t3', 't6')]))
  assert.deepEqual([sideBySide(order, 't1', 't4'), sideBySide(order, 't2', 't5'), sideBySide(order, 't3', 't6')], [true, true, true])
})

test('a term-to-term link weighs more than two terms sharing a note', () => {
  // `a` links `b` once, and shares two notes each with `c`, `d` and `e`; only two terms fit beside it, and `b` is one of them
  const terms = ['a', 'b', 'c', 'd', 'e'].map(term)
  const shared = (x, ...ts) => ts.map((t) => link(x, t))
  const links = [link('a', 'b'), ...shared('x1', 'a', 'c'), ...shared('x2', 'a', 'c'), ...shared('x3', 'a', 'd'), ...shared('x4', 'a', 'd'), ...shared('x5', 'a', 'e'), ...shared('x6', 'a', 'e')]
  assert.equal(sideBySide(ids(ringOrder(terms, links)), 'a', 'b'), true)
})

test('band radii shrink from one hop inward, with no path at zero', () => {
  const radii = [1, 2, 3, 0].map((band) => RingGeometry.bandRadius(band, 260, 70))
  assert.deepEqual(radii, [190, 120, 50, 0])
})
