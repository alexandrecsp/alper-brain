// The frontmatter helpers of the migrate steps: reading where a text's frontmatter ends, and setting one `key: value` line in it.

// The text split into its lines, and the index of the line closing its frontmatter (-1 for none).
export const frontOf = (text) => {
  const lines = text.split(/\r?\n/)
  return lines[0]?.trim() === '---' ? { lines, end: lines.findIndex((l, i) => i > 0 && l.trim() === '---') } : { lines, end: -1 }
}

// The text with its frontmatter's `key` line set to `value`, the text's line ends kept: the line is replaced where the first one is
// (any other of that key goes), else added at the end of the frontmatter, else a frontmatter holding it is added above the text.
export function setFrontLine(text, key, value) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n'
  const { lines, end } = frontOf(text)
  const line = `${key}: ${value}`
  if (end < 0) return `---${eol}${line}${eol}---${eol}${eol}${text}`
  const front = []
  let placed = false
  for (const l of lines.slice(1, end)) {
    if (!l.startsWith(`${key}:`)) front.push(l)
    else if (!placed) { front.push(line); placed = true }
  }
  if (!placed) front.push(line)
  return [lines[0], ...front, ...lines.slice(end)].join(eol)
}
