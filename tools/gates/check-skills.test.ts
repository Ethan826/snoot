import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { noRetrospective, notStarted } from "./skill-commit.ts"
import { skillProject } from "./skill-project.ts"

let project = skillProject()
beforeEach(() => {
  project.remove()
  project = skillProject()
  project.hook("SessionStart", { source: "startup" })
})
afterEach(() => project.remove())

const forTests = ["effect-v4", "readable-functional-code", "test-first"]
const line = "docs: a\n\nRetrospective: none to report."
const commit = (...args: ReadonlyArray<string>) =>
  project.gitAs("s1", ["commit", "-q", "-m", line, ...args])
const shell = (path: string, text: string) => {
  project.write({ [path]: text })
  project.git("add", "--", path)
}
const refusedFile = (path: string) =>
  `  ${path}\n${forTests.map((name) => `    .claude/skills/${name}/SKILL.md\n`).join("")}`
const questions = "## Questions for the owner\n\n- One?\n"
const passed = { status: 0, output: questions }

describe("a commit", () => {
  it("of documents passes, and shows the questions for the owner", () => {
    rmSync(project.logPath())
    shell("docs/a.md", "a\n")
    expect(project.gitAs("s1", ["commit", "-q", "-m", "docs: a"])).toEqual(
      passed,
    )
  })

  it("by a person passes, and shows nothing", () => {
    shell("test/a.ts", "B\n")
    expect(project.gitAs(undefined, ["commit", "-q", "-m", line])).toEqual({
      status: 0,
      output: "",
    })
    expect(project.log().map(({ kind }) => kind)).toEqual(["started", "reset"])
  })

  /** Commits with a copy of the check that can import no package. */
  const commitWithoutPackages = (session: string | undefined) => {
    const code = join(project.folder, "gates")
    cpSync("tools/gates", code, { recursive: true })
    shell("docs/a.md", "a\n")
    const args = ["commit", "-q", "-m", "docs: a"]
    return project.gitAs(session, args, project.root, code)
  }

  it("by a person passes where no packages are installed", () => {
    expect(commitWithoutPackages(undefined)).toEqual({ status: 0, output: "" })
  })

  it("by an agent fails where no packages are installed", () => {
    const { status, output } = commitWithoutPackages("s1")
    expect(status).toBe(1)
    expect(output).toContain("Cannot find package 'micromark'")
  })

  it("of a file that the shell changed needs the skills", () => {
    project.open("retrospective")
    shell("test/a.ts", "B\n")
    const { status, output } = commit()
    expect(status).toBe(1)
    expect(output).toContain(refusedFile("test/a.ts"))
    project.open(...forTests)
    expect(commit()).toEqual(passed)
  })

  it("of a deleted file needs the skills", () => {
    project.open("retrospective")
    project.git("rm", "-q", "test/a.ts")
    expect(commit().output).toContain(refusedFile("test/a.ts"))
  })

  it("of a file from a logged edit passes after a compaction", () => {
    project.open(...forTests)
    project.edit("test/a.ts", "B\n")
    project.hook("PostCompact")
    project.open("retrospective")
    project.git("add", "test/a.ts")
    expect(commit()).toEqual(passed)
  })

  it("of a path alone looks at that path alone", () => {
    project.open(...forTests)
    project.edit("test/a.ts", "B\n")
    project.hook("PostCompact")
    project.open("retrospective")
    shell('test/"é" b.ts', "B\n")
    expect(commit("test/a.ts")).toEqual(passed)
    expect(commit().output).toContain(refusedFile('test/"é" b.ts'))
  })

  it("that is amended needs the skills for what the amendment changes", () => {
    project.open("retrospective", ...forTests)
    shell("test/a.ts", "B\n")
    expect(commit()).toEqual(passed)
    project.hook("PostCompact")
    project.open("retrospective")
    expect(commit("--amend")).toEqual(passed)
    project.open("retrospective")
    shell("test/a.ts", "C\n")
    expect(commit("--amend").output).toContain(refusedFile("test/a.ts"))
  })

  it("needs the retrospective again after another commit", () => {
    project.open("retrospective", ...forTests)
    shell("test/a.ts", "B\n")
    expect(commit()).toEqual(passed)
    shell("test/a.ts", "C\n")
    expect(commit()).toEqual({ status: 1, output: noRetrospective })
  })

  it("of a vendored file needs no skill for the file", () => {
    project.open("retrospective")
    shell("tools/lint/copy.ts", "new\n")
    expect(commit()).toEqual(passed)
  })

  it("is refused when the hooks did not log the session", () => {
    shell("test/a.ts", "B\n")
    expect(project.gitAs("s2", ["commit", "-q", "-m", line])).toEqual({
      status: 1,
      output: notStarted,
    })
  })

  it("is refused when REVIEW.md has lost the section", () => {
    const lost =
      'skills: the staged REVIEW.md has no section "Questions for the owner". Restore it.\n'
    shell("REVIEW.md", "# R\n")
    expect(commit()).toEqual({ status: 1, output: lost })
    project.git("rm", "-q", "-f", "REVIEW.md")
    expect(commit()).toEqual({ status: 1, output: lost })
  })

  it("in a folder of a worktree uses the edits of another worktree", () => {
    const other = join(project.folder, "other")
    project.git("worktree", "add", "-q", other)
    project.open(...forTests)
    project.edit("test/a.ts", "B\n", other)
    project.hook("PostCompact")
    project.open("retrospective")
    shell("test/a.ts", "B\n")
    const below = join(project.root, "test")
    expect(project.gitAs("s1", ["commit", "-q", "-m", line], below)).toEqual(
      passed,
    )
  })

  it("in a linked worktree uses the log of the main one", () => {
    const other = join(project.folder, "other")
    project.git("worktree", "add", "-q", other)
    project.open("retrospective", ...forTests)
    project.write({ "../other/test/a.ts": "B\n" })
    const all = ["commit", "-q", "-a", "-m", line]
    expect(project.gitAs("s1", all, other)).toEqual(passed)
  })
})

describe("a merge", () => {
  const lines = (first: string, last: string) =>
    `${first}\n1\n2\n3\n4\n5\n6\n7\n8\n${last}\n`
  /** Two branches that change test/b.ts at its two ends. */
  const branches = (side: string, main: string) => {
    const save = (text: string, name: string) => {
      shell("test/b.ts", text)
      project.git("commit", "-q", "--allow-empty", "-m", name)
    }
    save(lines("a", "z"), "docs: b")
    project.git("switch", "-q", "-c", "side")
    save(side, "docs: side")
    project.git("switch", "-q", "main")
    save(main, "docs: main")
    shell("docs/a.md", "a\n")
    project.git("commit", "-q", "-m", "docs: more")
  }
  const merge = () =>
    project.gitAs("s1", ["merge", "-q", "--no-ff", "-m", line, "side"])

  it("that takes a whole file of one side passes", () => {
    branches(lines("B", "z"), lines("a", "z"))
    expect(merge()).toEqual(passed)
  })

  it("that joins both sides in a file needs the skills", () => {
    branches(lines("B", "z"), lines("a", "Y"))
    project.open("retrospective")
    const { status, output } = merge()
    expect(status).not.toBe(0)
    expect(output).toContain(refusedFile("test/b.ts"))
  })

  it("closes the retrospective", () => {
    branches(lines("B", "z"), lines("a", "z"))
    project.open("retrospective", ...forTests)
    expect(merge()).toEqual(passed)
    shell("test/b.ts", "C\n")
    expect(commit()).toEqual({ status: 1, output: noRetrospective })
  })
})

it("fails for a session with a name that is no file name", () => {
  mkdirSync(join(project.root, "docs"))
  writeFileSync(join(project.root, "docs/a.md"), "a\n")
  project.git("add", "docs/a.md")
  expect(
    project.gitAs("../x", ["commit", "-q", "-m", "docs: a"]).status,
  ).not.toBe(0)
})
