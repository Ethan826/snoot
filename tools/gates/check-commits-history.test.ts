import { writeFileSync } from "node:fs"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { commitProject, missing, slow } from "./commit-project.ts"

let project = commitProject()
beforeEach(() => {
  project.remove()
  project = commitProject()
})
afterEach(() => project.remove())

describe("the commits of an unusual history", () => {
  /** Starts a branch and a side branch, each with a commit of its own. */
  const diverge = (sidePath: string) => {
    project.git("init", "-q", "-b", "work")
    project.stage("src/old.ts")
    project.commit("docs: old")
    project.git("update-ref", "refs/remotes/origin/main", "HEAD")
    project.git("switch", "-q", "-c", "side")
    project.stage(sidePath)
    project.commit("build: on the side\n\nRetrospective: ok")
    project.git("switch", "-q", "work")
    project.stage("docs/a.md")
    project.commit("docs: on the branch")
  }
  it(
    "need no line for a merge that only joins two branches",
    () => {
      diverge("src/side.ts")
      project.git("merge", "-q", "--no-ff", "--no-commit", "side")
      expect(project.hookProblem("Merge side\n")).toEqual({
        status: 0,
        output: "",
      })
      project.commit("Merge side")
      expect(project.run()).toEqual({
        status: 0,
        output: "commits: OK. 3 checked.\n",
      })
    },
    slow,
  )

  it(
    "need the line for a merge that changes code itself",
    () => {
      diverge("src/side.ts")
      project.git("merge", "-q", "--no-ff", "--no-commit", "side")
      project.stage("src/in-the-merge.ts")
      expect(project.hookProblem("Merge side\n")).toEqual({
        status: 1,
        output: `commits: ${missing}\n`,
      })
      project.commit("Merge side")
      const { status, output } = project.run()
      expect(status).toBe(1)
      expect(output.replace(/[0-9a-f]{7,}/, "ID")).toBe(
        `commits: ID Merge side: ${missing}\n`,
      )
    },
    slow,
  )

  it(
    "are read in full, in UTF-8, and as they are in the repository",
    () => {
      project.git("init", "-q")
      project.commit("docs: old")
      project.git("update-ref", "refs/remotes/origin/main", "HEAD")
      project.git("config", "i18n.logOutputEncoding", "ISO-8859-1")
      project.commit("fix: a\n\nRetrospective: \u00E9t\u00E9")
      expect(project.run()).toEqual({
        status: 0,
        output: "commits: OK. 1 checked.\n",
      })
      const long = `${"a".repeat(99)}\n`.repeat(20_000)
      writeFileSync(join(project.root, "long"), `docs: long\n\n${long}`)
      project.git("commit", "-q", "--allow-empty", "--no-verify", "-F", "long")
      expect(project.run()).toEqual({
        status: 0,
        output: "commits: OK. 2 checked.\n",
      })
      const good = project.git("rev-parse", "HEAD").trim()
      project.stage("src/a.ts")
      project.commit("docs: changes src")
      project.git("replace", "HEAD", good)
      expect(project.run().status).toBe(1)
    },
    slow,
  )

  it(
    "need the line for a submodule in src, also one that Git ignores",
    () => {
      project.git("init", "-q")
      project.commit("docs: old")
      project.git("update-ref", "refs/remotes/origin/main", "HEAD")
      project.git("config", "diff.ignoreSubmodules", "all")
      const id = project.git("rev-parse", "HEAD").trim()
      project.git(
        "update-index",
        "--add",
        "--cacheinfo",
        `160000,${id},src/sub`,
      )
      expect(project.hookProblem("docs: a\n").status).toBe(1)
      project.commit("docs: a")
      expect(project.run().status).toBe(1)
    },
    slow,
  )

  it(
    "need the line for the first commit of another history",
    () => {
      project.git("init", "-q")
      project.commit("docs: old")
      project.git("update-ref", "refs/remotes/origin/main", "HEAD")
      project.git("switch", "-q", "--orphan", "other")
      project.stage("src/a.ts")
      project.commit("docs: a")
      expect(project.run().status).toBe(1)
    },
    slow,
  )
})
