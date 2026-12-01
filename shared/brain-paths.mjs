// The one home of the brain's paths, so a layout change is one edit: pathsOf gives every path of a brain by its root.
// The brain root is the folder holding BRAIN.md: `<repo or host>/.brain/`. It knows the current layout only: an old layout is
// known by the brain skill's migrate module alone, and by the note history's service, which reads old paths in past commits.
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { basename, dirname, join, relative } from 'node:path'

export const fwd = (p) => p.split('\\').join('/')

// A path relative to a folder, spelled with `/`.
export const relativeTo = (root, path) => fwd(relative(root, path))

// Every path of the layout tree under a brain root, as absolute paths with forward slashes.
export function pathsOf(root) {
  const at = (...parts) => fwd(join(root, ...parts))
  return {
    root: fwd(root),
    brainMd: at('BRAIN.md'),
    gitignore: at('.gitignore'),
    repos: at('repos'),
    card: (slug) => at('repos', `${slug}.md`),
    notes: at('notes'),
    repoNotesRoot: at('notes', 'repos'),
    repoNotes: (slug) => at('notes', 'repos', slug),
    sharedNotes: at('notes', 'shared'),
    domainNotes: at('notes', 'domain'),
    research: at('notes', 'research'),
    docs: at('docs'),
    repoDocs: (slug) => at('docs', 'repos', slug),
    sharedDocs: at('docs', 'shared'),
    prototypes: at('docs', 'prototypes'),
    local: at('.local'),
    config: at('.local', 'config.json'),
    reposJson: at('.local', 'repos.json'),
    drafts: at('.local', 'drafts'),
    specs: at('.local', 'specs'),
    snapshots: (slug) => at('.local', 'snapshots', slug),
    explore: at('.local', 'explore'),
    locks: at('.local', 'locks'),
    handoff: at('.local', 'handoff'),
  }
}

// The folder an authored note belongs in: notes/domain/ for a term, whatever its `repos`; any other type goes by its `repos` list, to its
// repository's notes for a list of one slug, else to notes/shared/.
export const noteHome = (root, repos, type) => {
  const at = pathsOf(root)
  if (type === 'term') return at.domainNotes
  return repos.length === 1 ? at.repoNotes(repos[0]) : at.sharedNotes
}

// The brain root of a folder that is a host or a `.brain/` itself: the `.brain/` folder, with forward slashes. It need not exist.
export const brainRootOf = (folder) => fwd(basename(folder) === '.brain' ? folder : join(folder, '.brain'))

// The brain a folder holds: its `.brain/` holding BRAIN.md, or the folder itself when it holds BRAIN.md. Null when
// the folder holds none.
export function findBrain(folder) {
  const inner = join(folder, '.brain')
  if (existsSync(join(inner, 'BRAIN.md'))) return fwd(inner)
  if (existsSync(join(folder, 'BRAIN.md'))) return fwd(folder)
  return null
}

// The layout this plugin reads. A brain records it twice: `layout: <n>` in BRAIN.md's frontmatter, which git carries to the team,
// and `"layout": <n>` in `.local/config.json`, which only this machine holds.
export const LAYOUT = 1

// The value of the `key: value` line in a text's frontmatter, a word without spaces; null when the text has no frontmatter or no such line.
function frontValue(text, key) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  if (lines[0]?.trim() !== '---') return null
  const end = lines.findIndex((l, i) => i > 0 && l.trim() === '---')
  const line = lines.slice(1, end < 0 ? 0 : end).map((l) => new RegExp(`^${key}:\\s*(\\S+)\\s*$`).exec(l)).find(Boolean)
  return line ? line[1] : null
}

// The layout number a line holds, a whole number; null for any other value or no line.
const layoutNumber = (value) => (Number.isInteger(value) && value >= 0 ? value : null)

// The shared line: the `layout` line of BRAIN.md's frontmatter.
function sharedLayout(root) {
  if (!existsSync(join(root, 'BRAIN.md'))) return null
  const value = frontValue(readFileSync(join(root, 'BRAIN.md'), 'utf8'), 'layout')
  return value !== null && /^\d+$/.test(value) ? layoutNumber(Number(value)) : null
}

// This machine's line: the `layout` of `.local/config.json`; a missing or unreadable file holds none.
function localLayout(root) {
  try {
    return layoutNumber(JSON.parse(readFileSync(pathsOf(root).config, 'utf8')).layout)
  } catch {
    return null
  }
}

// Both layout lines of the brain, each a whole number or null when it is missing.
export const layoutsOf = (root) => ({ shared: sharedLayout(root), local: localLayout(root) })

// Null when both layout lines of the brain equal LAYOUT; else the one line a script prints before it stops, naming the line that is off:
// a line newer than LAYOUT says to update the plugin (the wording `layoutOf` of the migrate module throws), any other says to migrate.
export function layoutProblem(root) {
  const { shared, local } = layoutsOf(root)
  const lines = [['BRAIN.md', shared], ['.local/config.json', local]]
  for (const [file, layout] of lines) {
    if (layout > LAYOUT) return `${file}: this brain's layout is ${layout}, newer than the plugin's ${LAYOUT}: update the plugin`
  }
  for (const [file, layout] of lines) {
    if (layout !== LAYOUT) return `${file}: this brain's layout is ${layout ?? 'missing'}, the plugin's is ${LAYOUT}: run /brain migrate`
  }
  return null
}

export const KINDS = new Set(['standalone', 'embedded', 'local'])

// The brain's kind, from the `kind` line in BRAIN.md's frontmatter. Null when the line is missing or names none.
export function kindOf(root) {
  const kind = frontValue(readFileSync(join(root, 'BRAIN.md'), 'utf8'), 'kind')
  return KINDS.has(kind) ? kind : null
}

// The brain's name: the last segment of its remote without `.git`, else the name of the folder holding `.brain/`
// (the folder itself for a brain not in a `.brain/`).
export function nameOf(root) {
  let remote = ''
  try {
    remote = execFileSync('git', ['-C', root, 'remote', 'get-url', 'origin'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true }).trim()
  } catch {}
  const segment = remote.replace(/\/+$/, '').split(/[/:]/).at(-1).replace(/\.git$/, '')
  return segment || basename(basename(root) === '.brain' ? dirname(root) : root)
}

// The brain root above a spec folder: `<brain>/.local/specs/NNN-<slug>` sits three levels below it.
export const brainOfSpec = (specDir) => fwd(dirname(dirname(dirname(specDir))))

// The spec folder holding a spec, track, milestone or ticket path: the folder straight under the brain's `.local/specs/`.
// The last `specs` folder of the path holds the spec, so a `specs` folder above the brain does not count. Null when the path has none.
export function specFolderOf(path) {
  const parts = fwd(path).split('/')
  const specsIndex = parts.findLastIndex((part, i) => part === 'specs' && i + 1 < parts.length)
  return specsIndex < 0 ? null : parts.slice(0, specsIndex + 2).join('/')
}
