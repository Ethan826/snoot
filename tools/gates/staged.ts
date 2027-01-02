// The staged files of the next commit.
import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"

/** The most bytes that Git may print. Node allows only 1 MiB by default. */
const outputLimit = 2 ** 30

/** Runs Git on the commits as they are, without `git replace`. */
export const git = (...args: ReadonlyArray<string>) =>
  execFileSync("git", ["--no-replace-objects", ...args], {
    encoding: "utf8",
    maxBuffer: outputLimit,
    stdio: ["ignore", "pipe", "ignore"],
  })

/** With -z, Git ends each path with a zero, and quotes no name. */
export const pathsIn = (output: string) =>
  output.split("\0").filter((path) => path !== "")

/** A file that moved counts at its old path and at its new one. */
const eachPath = ["--no-renames", "--ignore-submodules=none", "-z"] as const
export const namesOnly = ["--name-only", ...eachPath] as const

/** The other parents of the merge that is being committed, if there is one. */
const mergedCommits = () => {
  const path = git("rev-parse", "--git-path", "MERGE_HEAD").trimEnd()
  if (!existsSync(path)) return []
  return readFileSync(path, "utf8")
    .split("\n")
    .filter((id) => id !== "")
}

/** The staged files that differ from every parent of the next commit. */
export const stagedPaths = () => {
  const staged = (...parent: ReadonlyArray<string>) =>
    pathsIn(git("diff", "--cached", ...namesOnly, ...parent))
  try {
    const others = mergedCommits().map((id) => new Set(staged(id)))
    return staged().filter((path) => others.every((paths) => paths.has(path)))
  } catch {
    return undefined
  }
}

const hashOrNull = (hash = "") => (/^0*$/.test(hash) ? null : hash)

/**
 * Each staged file with Git's hash of its old and its new content, and whether
 * an old file changed its mode, such as from a plain file to an executable one.
 */
export const stagedHashes = () => {
  const raw = ["--raw", "--no-abbrev", ...eachPath]
  const parts = pathsIn(git("diff", "--cached", ...raw))
  return parts.flatMap((facts, index) => {
    const [oldMode, mode, oldHash, hash] = facts.slice(1).split(" ")
    const [before, after] = [hashOrNull(oldHash), hashOrNull(hash)]
    const isBoth = before !== null && after !== null
    const path = parts.at(index + 1)
    return index % 2 === 1 || path === undefined
      ? []
      : [{ path, before, after, isModeChanged: isBoth && oldMode !== mode }]
  })
}
