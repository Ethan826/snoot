import { renameSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { commitProject, missing, slow } from "./commit-project.ts"

let project = commitProject()
beforeEach(() => {
  project.remove()
  project = commitProject()
})
afterEach(() => project.remove())

describe("the commits of a branch", () => {
  it(
    "are those after origin/main, and each is checked",
    () => {
      project.git("init", "-q")
      project.commit("feat: old, before the rule")
      project.git("update-ref", "refs/remotes/origin/main", "HEAD")
      expect(project.run()).toEqual({
        status: 0,
        output: "commits: OK. 0 checked.\n",
      })
      project.commit("fix: a\n\nRetrospective: none to report.")
      project.commit("docs: b")
      expect(project.run()).toEqual({
        status: 0,
        output: "commits: OK. 2 checked.\n",
      })
      project.commit("feat: c")
      project.commit("docs: d")
      const { status, output } = project.run()
      expect(status).toBe(1)
      expect(output).toMatch(
        /^commits: [0-9a-f]{7,} feat: c: a commit of type feat/,
      )
    },
    slow,
  )

  it(
    "need the line if they change a file of src, test or tools",
    () => {
      project.git("init", "-q")
      project.commit("docs: old")
      project.git("update-ref", "refs/remotes/origin/main", "HEAD")
      project.stage("docs/a.md")
      project.commit("docs: a page")
      expect(project.run()).toEqual({
        status: 0,
        output: "commits: OK. 1 checked.\n",
      })
      project.stage('src/caf\u00E9 "b".ts')
      project.commit(
        "build: a file with a name that Git quotes\n\nRetrospective: ok",
      )
      expect(project.run()).toEqual({
        status: 0,
        output: "commits: OK. 2 checked.\n",
      })
      renameSync(join(project.root, "src"), join(project.root, "moved"))
      project.git("add", "--all")
      project.commit("docs: move it out of src")
      const { status, output } = project.run()
      expect(status).toBe(1)
      const [first = "", ...others] = output.trimEnd().split("\n")
      expect(first.replace(/[0-9a-f]{7,}/, "ID")).toBe(
        `commits: ID docs: move it out of src: ${missing}`,
      )
      expect(others).toEqual([])
    },
    slow,
  )

  it(
    "include a merge that has the type of a change",
    () => {
      project.git("init", "-q", "-b", "work")
      project.commit("docs: old")
      project.git("update-ref", "refs/remotes/origin/main", "HEAD")
      const merge = (text: string) => {
        project.git("switch", "-q", "-c", "side")
        project.commit("docs: on the side")
        project.git("switch", "-q", "work")
        project.git("merge", "-q", "--no-ff", "--no-verify", "-m", text, "side")
        project.git("branch", "-q", "-D", "side")
      }
      merge("Merge branch side")
      expect(project.run()).toEqual({
        status: 0,
        output: "commits: OK. 2 checked.\n",
      })
      merge("feat: hidden in a merge")
      expect(project.run().status).toBe(1)
    },
    slow,
  )

  it("need the line in the hook for a file that moves out of src", () => {
    project.git("init", "-q")
    project.stage("src/a.ts")
    project.commit("docs: old")
    project.git("mv", "src/a.ts", "a.ts")
    expect(project.hookProblem("docs: move\n").status).toBe(1)
  })

  it("fail the check when origin/main is not there", () => {
    project.git("init", "-q")
    project.commit("docs: a")
    expect(project.run()).toEqual({
      status: 2,
      output: "commits: FAIL: cannot find origin/main\n",
    })
  })

  it("can be checked one at a time from a file, as the hook does", () => {
    project.git("init", "-q")
    const file = join(project.root, "message")
    writeFileSync(file, "feat: a\n")
    expect(project.run(file)).toEqual({
      status: 1,
      output: `commits: ${missing}\n`,
    })
    writeFileSync(file, "feat: a\n\nRetrospective: done.\n")
    expect(project.run(file)).toEqual({ status: 0, output: "" })
  })

  it("need the line in the hook if a file of tools is staged", () => {
    project.git("init", "-q")
    const file = join(project.root, "message")
    writeFileSync(file, "build: a\n")
    project.stage("docs/a.md")
    expect(project.run(file)).toEqual({ status: 0, output: "" })
    project.stage("tools/a.ts")
    expect(project.run(file)).toEqual({
      status: 1,
      output: `commits: ${missing}\n`,
    })
  })

  it("fail the hook when Git cannot list the staged files", () => {
    const file = join(project.root, "message")
    writeFileSync(file, "docs: a\n")
    expect(project.run(file)).toEqual({
      status: 2,
      output: "commits: FAIL: cannot list the staged files\n",
    })
  })
})
