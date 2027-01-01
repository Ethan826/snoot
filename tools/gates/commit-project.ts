import { execFileSync, spawnSync } from "node:child_process"
import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { repository, temporaryFolder } from "./planted.ts"

/** These tests start Git many times, which is slow on a busy computer. */
export const slow = 60_000

/** What the check says of a commit without the line that it needs. */
export const missing =
  "a commit of type feat or fix, or one that changes src, test or tools, "
  + "needs a line that starts with `Retrospective: `"

const check = join(repository, "tools/gates/check-commits.ts")

/** A temporary folder for a repository, and the check of its commits. */
export const commitProject = () => {
  const { root, remove } = temporaryFolder()
  const run = (...args: ReadonlyArray<string>) => {
    const { status, stdout, stderr } = spawnSync("node", [check, ...args], {
      cwd: root,
      encoding: "utf8",
    })
    return { status, output: `${stdout}${stderr}` }
  }
  const git = (...args: ReadonlyArray<string>) =>
    execFileSync(
      "git",
      [
        ...["-c", "user.name=T", "-c", "user.email=t@example.com"],
        ...["-c", "commit.gpgsign=false", ...args],
      ],
      { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    )
  const commit = (text: string) =>
    git("commit", "-q", "--allow-empty", "--no-verify", "-m", text)
  const stage = (path: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), `${path}\n`)
    git("add", "--", path)
  }
  /** Runs the check as the hook does, on a message in a file. */
  const hookProblem = (text: string) => {
    const file = join(root, "message")
    writeFileSync(file, text)
    return run(file)
  }
  return { root, remove, run, git, commit, stage, hookProblem }
}
