// Assembles review.md from the section files review-changes' sub-agents wrote.
import { findings, ids } from './markdown-lines.mjs'

const AXES = [['standards', 'Standards', 'ST'], ['spec', 'Spec', 'SP'], ['consumers', 'Consumers', 'CN']]
const MARKS = ['escalate', 'violation', 'judgement']

/** A findings file's `## Map` rows, `- \`<path>\`: <IDs>; worst <mark>[; calls \`<path>\`, …]`, and its text without them. */
export const mapRows = (text) => {
  const m = /^##\s+Map\s*$([\s\S]*?)(?=^##\s|(?![\s\S]))/m.exec(text)
  if (!m) return { rows: [], text }
  const rows = m[1].split('\n').map((l) => /^\s*[-*]\s+`([^`]+)`:\s*((?:[A-Z]{2}\d+)(?:\s*,\s*[A-Z]{2}\d+)*)\s*;\s*worst\s+(escalate|violation|judgement)\s*(?:;\s*calls\s+(.*))?$/i.exec(l))
    .filter(Boolean)
    .map(([, path, idList, worst, calls]) => ({ path, ids: idList.split(',').map((s) => s.trim()), worst: worst.toLowerCase(), calls: [...(calls ?? '').matchAll(/`([^`]+)`/g)].map((c) => c[1]) }))
  return { rows, text: text.slice(0, m.index) + text.slice(m.index + m[0].length) }
}

/** One axis's Summary sentence: its findings, how many are flagged escalate, and its worst one. */
const axisLine = (name, text) => {
  const fs = findings(text)
  if (!fs.length) return `${name}: no findings.`
  const esc = fs.filter((f) => /\bescalate\b/i.test(f.text))
  const worst = esc[0] ?? fs.find((f) => /hard violation|built wrong|\bmissing\b|\bpartial\b|\bbreaks\b/i.test(f.text)) ?? fs[0]
  const what = worst.text.split('\n')[0].replace(/^\s*(?:[-*]\s+|#{1,4}\s+)?(?:\*\*)?[A-Z]{2}\d+(?:\*\*)?\s*/, '').replace(/\*\*/g, '').trim()
  return `${name}: ${fs.length} finding${fs.length > 1 ? 's' : ''}, ${esc.length} escalate; worst ${worst.id}, ${what.length > 140 ? `${what.slice(0, 137)}...` : what}`
}

/** DIAGRAMS.md's finding map from the map rows: each module with its IDs, marked by its worst finding. */
export const findingMap = (rows) => {
  if (!rows.length) return ''
  const nodes = new Map()
  const node = (path) => {
    if (!nodes.has(path)) nodes.set(path, { id: `m${nodes.size + 1}`, path, ids: [], worst: null })
    return nodes.get(path)
  }
  for (const r of rows) {
    const n = node(r.path)
    n.ids.push(...r.ids.filter((id) => !n.ids.includes(id)))
    if (n.worst === null || MARKS.indexOf(r.worst) < MARKS.indexOf(n.worst)) n.worst = r.worst
  }
  const edges = new Set(rows.flatMap((r) => r.calls.map((c) => `${node(r.path).id} --> ${node(c).id}`)))
  const label = (n) => `${n.id}["${n.path.replace(/"/g, "'")}${n.ids.length ? `<br>${n.ids.join(', ')}` : ''}"]${n.worst ? `:::${n.worst}` : ''}`
  return ['```mermaid', 'flowchart TD', ...[...nodes.values()].map((n) => `    ${label(n)}`), ...[...edges].map((e) => `    ${e}`),
    '    classDef violation stroke:#ef4444,fill:#ef444426', '    classDef judgement stroke:#f59e0b,fill:#f59e0b26', '    classDef escalate stroke:#8b5cf6,fill:#8b5cf626', '```'].join('\n')
}

/**
 * review-changes' step 6 from the files its sub-agents wrote: `review.<axis>[.<slug>].md`, each numbering its own
 * findings from 1. Numbers each axis straight on across its files, in the order given, under `## <Axis>` (and a
 * `### <slug>` per file when an axis has several), below the header and the Summary. The Summary is the file given,
 * or, without one, a line per axis and the finding map drawn from each file's `## Map` rows, which leave its text.
 * Returns { text, counts, renumbered }: the findings per axis, and each ID a later file's offset changed.
 */
export const assembleReview = ({ title, fixed, head, summary, sections }) => {
  const counts = {}
  const renumbered = []
  const body = []
  const lines = []
  const rows = []
  for (const [axis, name, prefix] of AXES) {
    const files = sections.filter((s) => s.axis === axis)
    if (!files.length) { if (axis !== 'consumers') lines.push(`${name}: not run.`); continue }
    body.push(`## ${name}`, '')
    let offset = 0
    let all = ''
    for (const s of files) {
      const own = [...new Set(findings(s.text).map((f) => f.id).filter((id) => id.startsWith(prefix)))]
      let text = s.text.trim()
      if (offset) {
        text = text.replace(new RegExp(`\\b${prefix}(\\d+)\\b`, 'g'), (id, n) => {
          if (!own.includes(id)) return id
          const to = `${prefix}${Number(n) + offset}`
          renumbered.push(`${s.slug ?? axis}: ${id} → ${to}`)
          return to
        })
      }
      const map = mapRows(text)
      rows.push(...map.rows)
      text = map.text.trim()
      all += `${text}\n`
      if (files.length > 1) body.push(`### ${s.slug ?? axis}`, '')
      body.push(text, '')
      offset += own.length
    }
    counts[name] = offset
    lines.push(axisLine(name, all))
  }
  const sum = summary?.trim() || ['## Summary', '', lines.join(' '), '', findingMap(rows)].join('\n').trim()
  const out = [`# Review: ${title}`, '', `**Fixed point:** ${fixed}`, '', `**Head:** ${head}`, '', sum, '', ...body]
  return { text: out.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n', counts, renumbered }
}
