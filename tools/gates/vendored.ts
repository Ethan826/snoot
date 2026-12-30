import { createHash } from "node:crypto"
import { lstatSync, readdirSync, readFileSync, readlinkSync } from "node:fs"
import { join, relative } from "node:path"

/** Directories of copied files, each with a VENDORED.json. */
export const vendoredDirectories = [
  ".claude/skills",
  "tools/lint",
  "tools/tsdoc",
]

interface Manifest {
  readonly source: string
  readonly tag: string
  readonly commit: string
  readonly path: string
  readonly own: ReadonlyArray<string>
  readonly files: Readonly<Record<string, string>>
}

const digest = (path: string): string =>
  createHash("sha256").update(readFileSync(path)).digest("hex")

const entriesUnder = (base: string, folder = base): ReadonlyArray<string> =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name)
    if (entry.name === "node_modules") return []
    return entry.isDirectory()
      ? entriesUnder(base, path)
      : [relative(base, path)]
  })

const fileProblem = (base: string, path: string, expected?: string) => {
  if (expected === undefined) return [`${path}: not in the manifest`]
  if (!lstatSync(join(base, path)).isFile()) return [`${path}: not a file`]
  return digest(join(base, path)) === expected ? [] : [`${path}: changed`]
}

/**
 * Compares a directory with its manifest. An empty answer means that every
 * copied file is present and unchanged, and that nothing was added.
 *
 * It cannot tell whether the manifest matches the release it names, or
 * whether a newer release exists.
 */
export const directoryProblems = (base: string): ReadonlyArray<string> => {
  const manifest: Manifest = JSON.parse(
    readFileSync(join(base, "VENDORED.json"), "utf8"),
  )
  const listed = Object.keys(manifest.files)
  const own = new Set(["VENDORED.json", ...manifest.own])
  const present = entriesUnder(base).filter((path) => !own.has(path))
  const origin = /^[0-9a-f]{40}$/.test(manifest.commit) ? [] : ["bad commit"]
  const empty = listed.length > 0 ? [] : ["the manifest lists no files"]
  const missing = listed
    .filter((path) => !present.includes(path))
    .map((path) => `${path}: missing`)
  const changed = present.flatMap((path) =>
    fileProblem(base, path, manifest.files[path]),
  )
  return [...origin, ...empty, ...missing, ...changed]
}

/** Codex reads .agents/skills, so it must link to the same copies. */
export const linkProblems = (root: string): ReadonlyArray<string> => {
  const link = join(root, ".agents/skills")
  const isLink = lstatSync(link).isSymbolicLink()
  return isLink && readlinkSync(link) === "../.claude/skills"
    ? []
    : [".agents/skills must link to ../.claude/skills"]
}
