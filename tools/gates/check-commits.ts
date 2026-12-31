// With the path of a file, checks the commit message in it, for the hook.
// Without one, checks every commit after origin/main. A merge
// commit needs no line, unless its subject has the type feat or fix.
import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { messageProblem } from "./commits.ts"

const base = "refs/remotes/origin/main"

const git = (...args: ReadonlyArray<string>) =>
  execFileSync("git", args, {
    encoding: "utf8",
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

const checkFile = (path: string) => {
  const problem = messageProblem(readFileSync(path, "utf8"))
  if (problem === undefined) return
  console.error(`commits: ${problem}`)
  process.exitCode = 1
}

const checkBranch = () => {
  if (!hasBase()) {
    console.error("commits: FAIL: cannot find origin/main")
    process.exitCode = 2
    return
  }
  const log = git("log", "-z", "--format=%h %s%n%B", `${base}..HEAD`)
  const commits = log.split("\0").filter((entry) => entry !== "")
  const problems = commits.flatMap((entry) => {
    const [name = "", ...body] = entry.split("\n")
    const problem = messageProblem(body.join("\n"))
    return problem === undefined ? [] : [`commits: ${name}: ${problem}`]
  })
  problems.forEach((problem) => console.error(problem))
  if (problems.length > 0) process.exitCode = 1
  else console.log(`commits: OK. ${commits.length} checked.`)
}

const [file] = process.argv.slice(2)
if (file === undefined) checkBranch()
else checkFile(file)
