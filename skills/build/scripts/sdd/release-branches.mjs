// The release branches RELEASE.md's **Offer** gives while a spec's base is still to be defined.

/** An `rlse/vX.Y.Z` branch's version and the three after it, by RELEASE.md; null for any other branch. */
export const releaseOf = (branch) => {
  const m = /^rlse\/v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(branch ?? '')
  if (!m) return null
  const [major, minor, patch] = m.slice(1).map(Number)
  return {
    version: `${major}.${minor}.${patch}`,
    next: { patch: `${major}.${minor}.${patch + 1}`, minor: `${major}.${minor + 1}.0`, major: `${major + 1}.0.0` },
  }
}

/**
 * The release branches RELEASE.md's **Offer** gives, from git's full ref names: the default branch when it is one,
 * then the highest version among the local and origin's branches, each once, as { branch, version, next }.
 */
export const releasesToOffer = (refs, defaultBranch) => {
  const found = refs
    .map((ref) => ref.replace(/^refs\/(?:heads|remotes\/origin)\//, ''))
    .filter(releaseOf)
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
  const picked = new Set([defaultBranch, found.at(-1)].filter(releaseOf))
  return [...picked].map((branch) => ({ branch, ...releaseOf(branch) }))
}
