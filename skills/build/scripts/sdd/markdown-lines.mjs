// Reads and writes the `**Line:** value` lines of a spec's Markdown files, and the findings of a review.md.

export const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
export const lineRe = (name) => new RegExp(`^\\*\\*${escape(name)}:\\*\\*[ \\t]*(.*)$`, 'm')

/** A `**Name:** value` line's value without backticks; null when absent. */
export const field = (md, name) => {
  const m = lineRe(name).exec(md)
  return m ? m[1].replace(/`/g, '').trim() : null
}

export const isNone = (v) => v === null || v === '' || /^none$/i.test(v)
export const orNull = (v) => (isNone(v) ? null : v)
/** A ticket's **Commit** SHA, without the `(squashed into M<NNN>)` mark a squash adds; null when none. */
export const commitOf = (md) => orNull(field(md, 'Commit'))?.split(/\s+/)[0] ?? null
export const heading = (md) => (/^#\s+(.*)$/m.exec(md)?.[1] ?? '').trim()

/** `a@x, b@y` → { a: 'x', b: 'y' }. */
export const atEntries = (v) =>
  isNone(v) ? {} : Object.fromEntries(v.split(',').map((e) => e.trim()).filter(Boolean).map((e) => e.split('@').map((s) => s.trim())))

/** A **Depends on**, **Builds after** or **Lands after** value → [{ track, n }]; track is null for a bare `NNN`. */
export const ids = (v) =>
  isNone(v)
    ? []
    : v.split(',').map((t) => t.trim()).filter(Boolean).map((t) => {
        const m = /^(?:([\w.-]+)\/)?(\d{1,3})\b/.exec(t)
        return m ? { track: m[1] ?? null, n: m[2].padStart(3, '0') } : { bad: t }
      })

const findingStart = /^(?=\s*(?:[-*]\s+|#{1,4}\s+)?(?:\*\*)?(?:ST|SP|CN)\d+\b)/m
/** A review.md's findings, each from its ID to the next ID or heading: [{ id, text, start }]. */
export const findings = (reviewMd) => {
  let start = 0
  return reviewMd.split(findingStart).map((f) => {
    const at = start
    start += f.length
    const id = /^\s*(?:[-*]\s+|#{1,4}\s+)?(?:\*\*)?((?:ST|SP|CN)\d+)\b/.exec(f)?.[1]
    if (!id) return null
    const end = f.indexOf(id) + id.length
    const cut = /^#{1,4}\s/m.exec(f.slice(end))
    return { id, text: cut ? f.slice(0, end + cut.index) : f, start: at }
  }).filter(Boolean)
}

/** The findings in a review.md flagged escalate with no **Answer** line, by their IDs. */
export const unanswered = (reviewMd) =>
  findings(reviewMd).filter((f) => /\bescalate\b/i.test(f.text) && !/\*\*Answer:\*\*/.test(f.text)).map((f) => f.id)

/**
 * The findings build's fixer takes, by their IDs: each with no **Fixed** or **Not fixed** line yet, that is not
 * marked **keep**, and, when flagged escalate, whose **Answer** fixes it rather than skips it.
 */
export const toFix = (reviewMd) =>
  findings(reviewMd)
    .filter(({ text }) => !/\*\*(?:Fixed|Not fixed):\*\*/i.test(text))
    .filter(({ text }) => /\bescalate\b/i.test(text)
      ? /\*\*Answer:\*\*/.test(text) && !/\*\*Answer:\*\*\s*skip/i.test(text)
      : !/\*\*keep\*\*/i.test(text))
    .map((f) => f.id)

/** Writes `**<line>:** <value>` under finding `id` of a review.md, replacing that line when the finding has one. */
export const markFinding = (reviewMd, id, line, value) => {
  const f = findings(reviewMd).find((x) => x.id === id)
  if (!f) throw new Error(`No finding ${id} in the review`)
  const { start } = f
  const body = f.text.replace(/\s+$/, '')
  const re = new RegExp(`^([ \\t]*)\\*\\*${escape(line)}:\\*\\*.*$`, 'm')
  const indent = /^\s*[-*]\s/.test(body) ? '  ' : ''
  const next = re.test(body) ? body.replace(re, (_, ind) => `${ind}**${line}:** ${value}`) : `${body}\n\n${indent}**${line}:** ${value}`
  return reviewMd.slice(0, start) + next + reviewMd.slice(start + body.length)
}

/** The step of build's Phase table a call resumes an open milestone at. */
export const resumeStep = (phase, ticketsDone) => {
  switch (phase) {
    case 'review': return 6
    case 'decide': case 'ask': return 7
    case 'fix': return 8
    case 'check': case 'waits': case 'failed': return 9
    case 'squash': return 10
    default: return ticketsDone ? 6 : 4
  }
}


/** Sets a `**name:** value` line in md; when absent, inserts it under the `after` line. Returns the new text. */
export const setLine = (md, name, value, after) => {
  const re = lineRe(name)
  if (re.test(md)) return md.replace(re, () => `**${name}:** ${value}`)
  if (!after) throw new Error(`No **${name}:** line, and no --after line to create it under`)
  const a = lineRe(after).exec(md)
  if (!a) throw new Error(`No **${name}:** line, and no **${after}:** line to create it under`)
  const end = a.index + a[0].length
  return `${md.slice(0, end)}\n\n**${name}:** ${value}${md.slice(end)}`
}

/** Appends an entry to a line, unless the line already ends with it. */
export const appendLine = (md, name, entry, sep = '; ', after) => {
  const v = field(md, name)
  if (v === null || isNone(v)) return setLine(md, name, entry, after)
  if (v.split(sep.trim()).map((s) => s.trim()).at(-1) === entry.trim()) return md
  return setLine(md, name, `${v}${sep}${entry}`)
}
