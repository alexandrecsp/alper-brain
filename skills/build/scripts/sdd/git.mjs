// Reads a repository's git state for a spec: its branches, whether it is clean, and what its base holds.
import { spawnSync } from 'node:child_process'
import { releasesToOffer } from './release-branches.mjs'

export const git = (root, args) => {
  const r = spawnSync('git', ['-C', root, ...args], { encoding: 'utf8' })
  return r.status === 0 ? r.stdout.trim() : null
}

/** A spec's branch prefix, by build's **Branches**: `sdd/<spec-number>/`, the number its folder name starts with. */
export const branchPrefix = (specFolder) => `sdd/${/^\d+/.exec(specFolder)?.[0] ?? specFolder}/`

const listBranches = (root, glob) =>
  (git(root, ['branch', '--list', '--format=%(refname:short)', glob]) ?? '').split('\n').filter(Boolean)

export const repoState = (root, specFolder, base) => {
  if (!root || git(root, ['rev-parse', '--git-dir']) === null) return { root: root ?? null, git: false }
  const prefix = branchPrefix(specFolder)
  const branches = listBranches(root, `${prefix}*`)
  // Branches still named under the whole folder name, from before they took the spec number. A pr-M branch keeps
  // its name, since a PR opened from it names it.
  const old = `sdd/${specFolder}/`
  const rename = old === prefix ? [] : listBranches(root, `${old}*`)
    .map((from) => from.slice(old.length))
    .filter((n) => !n.startsWith('pr-M'))
    .map((n) => ({ root, from: old + n, to: prefix + n }))
  let baseBranch = base ?? null
  let baseFrom = base ? 'spec' : null
  if (!baseBranch) {
    const d = git(root, ['symbolic-ref', '--short', 'refs/remotes/origin/HEAD'])
    if (d) { baseBranch = d.replace(/^origin\//, ''); baseFrom = 'remote' }
  }
  const specBranch = branches.includes(`${prefix}spec`)
  const releases = base || specBranch ? [] : releasesToOffer(
    (git(root, ['for-each-ref', '--format=%(refname)', 'refs/heads/rlse/', 'refs/remotes/origin/rlse/']) ?? '').split('\n').filter(Boolean),
    baseBranch,
  )
  return {
    root,
    git: true,
    head: git(root, ['symbolic-ref', '--short', '-q', 'HEAD']),
    clean: (git(root, ['status', '--porcelain']) ?? 'x') === '',
    base: baseBranch,
    baseFrom,
    releases,
    specBranch,
    branches,
    rename,
  }
}

export const isAncestor = (root, sha, base) =>
  spawnSync('git', ['-C', root, 'merge-base', '--is-ancestor', sha, base]).status === 0
