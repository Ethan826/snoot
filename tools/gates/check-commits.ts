// With the path of a file, checks the commit message in it against the staged
// files, for the hook. Without one, checks every commit after origin/main. For
// a merge commit, only a file that differs from every parent counts, so a merge
// that only joins two branches needs no line, unless its type is feat or fix.
import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { messageProblem } from "./commits.ts"

const base = "refs/remotes/origin/main"

/** The most bytes that Git may print. Node allows only 1 MiB by default. */
const outputLimit = 2 ** 30

/** Runs Git on the commits as they are, without `git replace`. */
const git = (...args: ReadonlyArray<string>) =>
  execFileSync("git", ["--no-replace-objects", ...args], {
    encoding: "utf8",
    maxBuffer: outputLimit,
    stdio: ["ignore", "pipe", "ignore"],
  })

const hasBase = () => {
  try {
    git("rev-parse", "--verify", "--quiet", `${base}^{commit}`)
    return true
  } catch {
    return false
  }
}

/** With -z, Git ends each path with a zero, and quotes no name. */
const pathsIn = (output: string) =>
  output.split("\0").filter((path) => path !== "")

/** A file that moved counts at its old path and at its new one. */
const namesOnly = [
  "--name-only",
  "--no-renames",
  "--ignore-submodules=none",
  "-z",
] as const

/** The other parents of the merge that is being committed, if there is one. */
const mergedCommits = () => {
  const path = git("rev-parse", "--git-path", "MERGE_HEAD").trimEnd()
  if (!existsSync(path)) return []
  return readFileSync(path, "utf8")
    .split("\n")
    .filter((id) => id !== "")
}

/** The staged files that differ from every parent of the next commit. */
const stagedPaths = () => {
  const staged = (...parent: ReadonlyArray<string>) =>
    pathsIn(git("diff", "--cached", ...namesOnly, ...parent))
  try {
    const others = mergedCommits().map((id) => new Set(staged(id)))
    return staged().filter((path) => others.every((paths) => paths.has(path)))
  } catch {
    return undefined
  }
}

const checkFile = (path: string) => {
  const paths = stagedPaths()
  if (paths === undefined) {
    console.error("commits: FAIL: cannot list the staged files")
    process.exitCode = 2
    return
  }
  const problem = messageProblem(readFileSync(path, "utf8"), paths)
  if (problem === undefined) return
  console.error(`commits: ${problem}`)
  process.exitCode = 1
}

/** With -c, Git lists the files of a merge that differ from every parent. */
const treeOptions = ["-c", "--root", "--no-commit-id", "-r"] as const

const changedPaths = (id: string) =>
  pathsIn(git("diff-tree", ...treeOptions, ...namesOnly, id))

const checkBranch = () => {
  if (!hasBase()) {
    console.error("commits: FAIL: cannot find origin/main")
    process.exitCode = 2
    return
  }
  const format = ["--encoding=UTF-8", "--format=%H%n%h %s%n%B"]
  const log = git("log", "-z", ...format, `${base}..HEAD`)
  const commits = log.split("\0").filter((entry) => entry !== "")
  const problems = commits.flatMap((entry) => {
    const [id = "", name = "", ...body] = entry.split("\n")
    const problem = messageProblem(body.join("\n"), changedPaths(id))
    return problem === undefined ? [] : [`commits: ${name}: ${problem}`]
  })
  problems.forEach((problem) => console.error(problem))
  if (problems.length > 0) process.exitCode = 1
  else console.log(`commits: OK. ${commits.length} checked.`)
}

const [file] = process.argv.slice(2)
if (file === undefined) checkBranch()
else checkFile(file)
