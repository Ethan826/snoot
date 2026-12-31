import { execFileSync, spawnSync } from "node:child_process"
import { writeFileSync } from "node:fs"
import { join } from "node:path"
import { afterAll, afterEach, describe, expect, it } from "vitest"
import { messageProblem } from "./commits.ts"
import { repository, temporaryFolder } from "./planted.ts"

const missing =
  "a feat or fix commit needs a line that starts with `Retrospective: `"

/** These tests start Git many times, which is slow on a busy computer. */
const slow = 60_000

const message = (...lines: ReadonlyArray<string>) => `${lines.join("\n")}\n`

describe("the message of a commit", () => {
  it.each([
    "feat: a",
    "fix: a",
    "feat(cli): a",
    "fix!: a",
    "feat(cli)!: a",
    "Feat: a",
    "fixup! feat: a",
    "squash! fix: a",
    "amend! fix: a",
    "feat : a",
    "feat (cli): a",
    " fix: a",
  ])("needs a retrospective line after %j", (subject) => {
    expect(messageProblem(message(subject, "", "Body."))).toBe(missing)
    const told = "Retrospective: no failure to report."
    expect(messageProblem(message(subject, "", told))).toBeUndefined()
  })

  it.each(["docs: a", "build: a", "feature: a", "fixes a", "a feat: b"])(
    "needs none after %j",
    (subject) => {
      expect(messageProblem(message(subject))).toBeUndefined()
    },
  )

  it.each([
    "Retrospective:",
    "Retrospective:   ",
    "Retrospective:done",
    "Retrospective: \u200B",
    "Retrospective: .",
    "# Retrospective: done",
    "The Retrospective: done",
    "retrospective done",
  ])("does not count %j as the line", (line) => {
    expect(messageProblem(message("fix: a", "", line))).toBe(missing)
  })

  it("skips comments and blank lines before the subject", () => {
    expect(messageProblem(message("# note", "", "fix: a"))).toBe(missing)
  })

  it("refuses an empty message", () => {
    expect(messageProblem("\n# only a comment\n")).toBe("the message is empty")
  })
})

describe("the commits of a branch", () => {
  let temporary = temporaryFolder()
  afterEach(() => {
    temporary.remove()
    temporary = temporaryFolder()
  })
  afterAll(() => temporary.remove())

  const check = join(repository, "tools/gates/check-commits.ts")
  const run = (...args: ReadonlyArray<string>) => {
    const { status, stdout, stderr } = spawnSync("node", [check, ...args], {
      cwd: temporary.root,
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
      { cwd: temporary.root, encoding: "utf8" },
    )
  const commit = (text: string) =>
    git("commit", "-q", "--allow-empty", "--no-verify", "-m", text)

  it(
    "are those after origin/main, and each is checked",
    () => {
      git("init", "-q")
      commit("feat: old, before the rule")
      git("update-ref", "refs/remotes/origin/main", "HEAD")
      expect(run()).toEqual({ status: 0, output: "commits: OK. 0 checked.\n" })
      commit("fix: a\n\nRetrospective: none to report.")
      commit("docs: b")
      expect(run()).toEqual({ status: 0, output: "commits: OK. 2 checked.\n" })
      commit("feat: c")
      commit("docs: d")
      const { status, output } = run()
      expect(status).toBe(1)
      expect(output).toMatch(/^commits: [0-9a-f]{7,} feat: c: a feat or fix/)
    },
    slow,
  )

  it(
    "include a merge that has the type of a change",
    () => {
      git("init", "-q", "-b", "work")
      commit("docs: old")
      git("update-ref", "refs/remotes/origin/main", "HEAD")
      const merge = (text: string) => {
        git("switch", "-q", "-c", "side")
        commit("docs: on the side")
        git("switch", "-q", "work")
        git("merge", "-q", "--no-ff", "--no-verify", "-m", text, "side")
        git("branch", "-q", "-D", "side")
      }
      merge("Merge branch side")
      expect(run()).toEqual({ status: 0, output: "commits: OK. 2 checked.\n" })
      merge("feat: hidden in a merge")
      expect(run().status).toBe(1)
    },
    slow,
  )

  it("fail the check when origin/main is not there", () => {
    git("init", "-q")
    commit("docs: a")
    expect(run()).toEqual({
      status: 2,
      output: "commits: FAIL: cannot find origin/main\n",
    })
  })

  it("can be checked one at a time from a file, as the hook does", () => {
    const file = join(temporary.root, "message")
    writeFileSync(file, "feat: a\n")
    expect(run(file)).toEqual({ status: 1, output: `commits: ${missing}\n` })
    writeFileSync(file, "feat: a\n\nRetrospective: done.\n")
    expect(run(file)).toEqual({ status: 0, output: "" })
  })
})
